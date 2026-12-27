"""Local CPU-only adapter for jiang-bo-yue/Cabo champion_v7."""
import hashlib
import json
import os
import sys
import traceback
from collections import defaultdict
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1] / ".third-party" / "Cabo"
sys.path.insert(0, str(root))
from cabo import rules as R
from cabo.ref_env import CaboRefEnv

if os.getenv("CABO_ONNX"):
    import onnxruntime as ort
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    session = ort.InferenceSession(os.environ["CABO_ONNX"], sess_options=options,
                                   providers=["CPUExecutionProvider"])

    def scores_for(obs):
        return np.concatenate([session.run(None, {"obs": row[None]})[0] for row in obs])
else:
    import torch
    from cabo.model import CaboActorBeliefNet

    torch.set_num_threads(1)
    weight = root / "runs/cabo5_100pt_v7/champion_v7.pt"
    if hashlib.sha256(weight.read_bytes()).hexdigest() != "614e0c6eb7e54d4cf9846194dbb0f0e84a191c67e2b060432f16f732658a6a3f":
        raise ValueError("v7 checkpoint mismatch")
    actor = CaboActorBeliefNet.from_checkpoint(
        torch.load(weight, map_location="cpu", weights_only=True), torch.device("cpu")
    ).eval()


    @torch.inference_mode()
    def scores_for(obs):
        return actor(torch.from_numpy(obs), return_belief=False)[0].numpy()


def rank(c):
    return 0 if c >= 52 else c // 4 + 1


def groups(v):
    n, me = len(v["hands"]), v["turn"]
    others = [(me - j) % n for j in range(1, n)]
    if n <= 5:
        return [[me] + others]
    # Cover all opponents while retaining order and the caller in both windows.
    caller = v["caller"]
    pool = [j for j in others if j != caller]
    size = 4 - int(caller is not None)
    return [[me] + [j for j in others if j == caller or j in group]
            for group in (pool[:size], pool[-size:])]


def observation(v, seats):
    env = CaboRefEnv(seed=0, allow_blind_multi=False)
    env.reset_match(round_num=v["round"])
    env.hands.fill(-1)
    env.known.fill(-1)
    env.public_known_by.fill(False)
    env.card_origin.fill(-1)
    env.cum_scores.fill(int(np.mean(v["scores"])))
    env.reset_used.fill(True)
    for rel, seat in enumerate(seats):
        env.cum_scores[rel] = v["scores"][seat]
        env.reset_used[rel] = v["revived"][seat]
        memory = v["memory"] if rel == 0 else v["known"][seat]
        for j, c in enumerate(v["hands"][seat]):
            if c is None:
                continue
            # Only occupancy, never sample or request other players' hidden values.
            env.hands[rel, j] = 0
            env.card_origin[rel, j] = 0 if j >= 2 else 1
            if j >= 2 and rel:
                env.known[rel, rel, j] = 0
            if memory[j] is not None:
                env.known[0, rel, j] = memory[j]
                env.public_known_by[rel, j, 0] = True
    env.turn_count = v["steps"]
    if v["caller"] is not None:
        env.cabo_caller = seats.index(v["caller"])
        env.cabo_turns_left = min(4, env.cabo_caller)
    n = len(v["scores"])
    total = 52 if n <= 4 else 78 if n <= 6 else 104
    env.deck_ptr = 52 - max(1, round(31 * v["left"] / (total - 4*n - 1)))
    pile = [rank(c) for c in v["pile"]]
    env.discard_stack = np.asarray(pile, dtype=np.int64)
    env.discard_len = len(pile)
    if v["phase"] == "drawn":
        env.phase = R.PHASE_RESOLVE_DRAWN
        env.has_drawn = True
        env.drawn_card = rank(v["draw"])
    for i, ev, card, count, target, slot, own in v["events"]:
        if i not in seats:
            continue
        a = seats.index(i)
        t = seats.index(target) if target in seats else -1
        env.history[:-1] = env.history[1:].copy()
        env.history[-1] = [a, ev, card, count, t, slot, own]
        if ev == R.EVT_DRAW_DISCARD_SWAP:
            env.discard_draws_count[a] += 1
            env.last_discard_draw_val[a] = card
        if ev == R.EVT_MULTI_OK:
            env.multi_successes[a] += 1
        if ev == R.EVT_SWAP_POWER:
            env.swaps_used[a] += 1
        if ev == R.EVT_PEEK_OR_SPY:
            (env.peeks_used if a == t else env.spies_used)[a] += 1

    # Scale counts back to the training deck, including the 1.5 and 2 pack variants.
    def unseen(player):
        counts = R.DECK_COUNTS * (total / 52)
        known = env.known[player]
        seen = list(env.discard_stack[:env.discard_len]) + list(known[known >= 0])
        if env.has_drawn:
            seen.append(env.drawn_card)
        return np.maximum(0, counts - np.bincount(seen, minlength=14)) * (52 / total)
    env.get_unseen_counts = unseen
    return env


def decide(v):
    windows = groups(v)
    envs = [observation(v, seats) for seats in windows]

    def choose():
        obs = np.stack([env.get_obs(0) for env in envs])
        logits = scores_for(obs)
        scores = defaultdict(list)
        for env, seats, row in zip(envs, windows, logits):
            legal = env.legal_action_mask()
            legal[[R.ACT_BLOAT_2, R.ACT_BLOAT_3, R.ACT_MULTI_MATCH]] = False
            for code in np.flatnonzero(legal).tolist():
                if R.ACT_OPP_SLOT_BASE <= code < R.ACT_STACK_SLOT_BASE:
                    rel, slot = R.decode_opp_slot_action(code)
                    if rel >= len(seats):
                        continue
                    key = ("target", seats[rel], slot)
                else:
                    key = code
                scores[key].append(float(row[code]))
        if not scores:
            return R.ACT_DISCARD_OR_SKIP
        return max(scores, key=lambda k: sum(scores[k])/len(scores[k]))

    action = choose()
    if action == R.ACT_CABO:
        return dict(type="call")
    if action == R.ACT_DRAW_DECK:
        return dict(type="draw")
    if action == R.ACT_DRAW_DISCARD:
        for env in envs:
            env.phase = R.PHASE_RESOLVE_DRAWN
            env.drawn_card = rank(v["top"])
            env.drawn_from_discard = env.has_drawn = True
            env.discard_len -= 1
        action = choose()
    if R.ACT_STACK_SLOT_BASE <= action < R.ACT_STACK_SLOT_END:
        anchor = action - R.ACT_STACK_SLOT_BASE
        return dict(type="replace", slots=[j for j, val in enumerate(v["memory"])
                                          if val == v["memory"][anchor] and val is not None])
    if action != R.ACT_DISCARD_OR_SKIP:
        return dict(type="replace", slots=[action - R.ACT_OWN_SLOT_BASE])
    value = rank(v["draw"])
    if 7 <= value <= 12:
        for env in envs:
            env.has_drawn = False
            env.discard_stack = np.append(env.discard_stack, value)
            env.discard_len += 1
            env.phase = R.PHASE_PEEK if value <= 8 else R.PHASE_SPY if value <= 10 else R.PHASE_SWAP_OWN
        skill = choose()
        if skill != R.ACT_DISCARD_OR_SKIP and value >= 11:
            slot = skill - R.ACT_OWN_SLOT_BASE
            for env in envs:
                env.phase = R.PHASE_SWAP_OPP
                env.swap_own_slot = slot
            target = choose()
            if isinstance(target, tuple):
                return dict(type="skill", own=slot, seat=target[1], slot=target[2])
        if isinstance(skill, tuple):
            return dict(type="skill", seat=skill[1], slot=skill[2])
        if value <= 8 and skill != R.ACT_DISCARD_OR_SKIP:
            return dict(type="skill", seat=v["turn"], slot=skill - R.ACT_OWN_SLOT_BASE)
    return dict(type="discard")


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"champion_v7")

    def do_POST(self):
        try:
            length = int(self.headers["Content-Length"])
            if not 0 < length <= 65536:
                raise ValueError("invalid length")
            reply = json.dumps(decide(json.loads(self.rfile.read(length)))).encode()
        except Exception:
            traceback.print_exc()
            self.send_error(400)
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(reply)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    for count in (1, 2):
        env = CaboRefEnv(seed=0)
        env.reset_match()
        scores_for(np.stack([env.get_obs(0)] * count))
    HTTPServer(("127.0.0.1", int(os.getenv("AI_PORT","8766"))), Handler).serve_forever()
