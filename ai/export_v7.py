"""Export one observation per inference and compare with the original actor."""
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch

from worker import actor, R


class Scores(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.actor = actor

    def forward(self, obs):
        return self.actor(obs, return_belief=False)[0]


out = Path(sys.argv[1])
model = Scores().eval()
torch.manual_seed(3)
example = torch.randn(1, R.OBS_DIM)
torch.onnx.export(model, example, str(out), opset_version=17, dynamo=False,
                  input_names=["obs"], output_names=["scores"])
session = ort.InferenceSession(str(out), providers=["CPUExecutionProvider"])
for _ in range(64):
    x = torch.rand_like(example)
    y = model(x).detach().numpy()
    z = session.run(None, {"obs": x.numpy()})[0]
    np.testing.assert_allclose(y, z, atol=0.0001, rtol=0.0001)
print("64 inference comparisons passed")
