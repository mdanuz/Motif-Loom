// One of the fur baker's helper threads: draws the hairs for one band of rows of the map into
// arrays shared with the baker (see setPeltParallel in app/material.js), then reports done.
import { parentPort } from "node:worker_threads";
import { peltBand } from "../app/material.js";

parentPort.on("message", (j) => {
  try {
    peltBand(j.mat, j.n, j.s, j.labels, j.F, { y0: j.y0, y1: j.y1, Z: j.Z });
  } catch (err) {
    Atomics.store(j.done, 1, 1);
    process.stderr.write(`fur worker: ${err && err.stack ? err.stack : err}\n`);
  }
  Atomics.add(j.done, 0, 1);
  Atomics.notify(j.done, 0);
});
