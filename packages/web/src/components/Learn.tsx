import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { blank, defaults, fit, read, history, update } from "../engine/editor";
import { run } from "../engine/workerPool";
import { algorithms } from "./Controls";
import type { Config } from "../wasm/client";
const lessons = [
  [
    "Octile vs. Chebyshev",
    "With geometric diagonals, Octile is a tighter lower bound. Compare expanded cells.",
  ],
  [
    "Concave trap",
    "Greedy follows the goal into a dead end. Watch it backtrack around the wall.",
  ],
  [
    "Weighted swamp",
    "The fewest steps can be expensive. Compare BFS with a least-cost detour.",
  ],
  [
    "Corner-cutting illusion",
    "Try slipping between two blocked neighbors. Only one movement policy allows it.",
  ],
  [
    "Tie-breaking plateau",
    "Many cells have equal f. Favoring higher g can reach the goal much sooner.",
  ],
  [
    "Weighted A* trade-off",
    "A larger heuristic weight cuts exploration on this map at the expense of path cost.",
  ],
  [
    "When Manhattan overestimates",
    "A diagonal costs less than two straight moves. Check the cost of the route Manhattan returns.",
  ],
  [
    "Unreachable island",
    "Both searches must exhaust the reachable region to rule out a path.",
  ],
] as const;
const guide = [
  [
    "BFS visits one layer of neighbors at a time. It always finds the fewest hops when a route exists. Use it for uniform terrain and equal steps, and avoid it when costs vary.",
    "O(V + E)",
  ],
  [
    "DFS follows the last branch it discovered. An explicit stack lets it return to earlier forks. Use it to explore connectivity, never to guarantee a shortest path.",
    "O(V + E)",
  ],
  [
    "Dijkstra expands the cheapest known arrival first. It guarantees minimum cost for every supported terrain. Use it as a baseline when no trustworthy heuristic is available.",
    "O((V + E) log V)",
  ],
  [
    "A* adds estimated distance remaining to the cost so far. An admissible estimate guarantees an optimal result. Use Octile with geometric steps and avoid Manhattan when diagonals are cheap.",
    "O((V + E) log V) with a consistent heuristic",
  ],
  [
    "Greedy ranks cells solely by estimated distance to the goal. Obstacles can lure it into long detours. Use it to study heuristic behavior when optimality is optional.",
    "O((V + E) log V)",
  ],
  [
    "Weighted A* multiplies the remaining estimate by w. For a consistent estimate the cost is at most w times the optimum. Use w = 1 for an optimal result with an admissible heuristic.",
    "O((V + E) log V)",
  ],
  [
    "Bidirectional BFS expands a complete layer from the smaller frontier at each turn. It minimizes hops, so use it on uniform grids with equal step costs. Avoid it when a cheap detour matters.",
    "O(V + E)",
  ],
  [
    "Bidirectional Dijkstra searches from both endpoints and preserves forward edge costs in reverse. It waits until the two queue minima cannot beat the best connection. Use it for minimum cost on weighted terrain when both endpoints are known.",
    "O((V + E) log V)",
  ],
  [
    "Jump Point Search skips equivalent moves on uniform 8-way maps. It uses precomputed rays to reach goals and forced turns, then restores every step. It is optimal with strict corners and supported movement costs. Avoid weighted terrain.",
    "O(V log V) with eight linear sweeps",
  ],
] as const;
export function experiment(i: number) {
  const grid = blank(20, 13),
    a: Config = [...defaults],
    b: Config = [...defaults];
  grid.start = 121;
  grid.goal = 138;
  const wall = (x: number, y: number) => (grid.cells[y * 20 + x] = 0);
  switch (i) {
    case 0:
      grid.start = 21;
      grid.goal = 238;
      a[1] = 3;
      break;
    case 1:
      for (let y = 2; y <= 10; y++) wall(14, y);
      for (let x = 5; x < 14; x++) {
        wall(x, 2);
        wall(x, 10);
      }
      a[0] = 4;
      break;
    case 2:
      a[0] = 0;
      a[2] = b[2] = 4;
      for (let y = 4; y <= 8; y++)
        for (let x = 6; x <= 13; x++) grid.cells[y * 20 + x] = 20;
      break;
    case 3:
      grid.start = 0;
      grid.goal = 239;
      wall(1, 0);
      wall(0, 1);
      b[3] = 2;
      break;
    case 4:
      grid.start = 21;
      grid.goal = 238;
      a[1] = b[1] = 2;
      a[2] = b[2] = 4;
      a[4] = 0;
      break;
    case 5:
    case 6:
      for (const id of [
        4, 26, 33, 38, 39, 43, 47, 48, 52, 56, 66, 67, 74, 77, 96, 101, 102,
        107, 113, 114, 124, 128, 140, 144, 149, 152, 158, 159, 160, 175, 177,
        185, 191, 192, 199, 206, 208, 209, 224, 226, 227, 244, 249, 257, 258,
      ])
        grid.cells[id] = 0;
      if (i === 5) {
        b[0] = 5;
        b[7] = 3;
      } else b[1] = 2;
      break;
    case 7:
      a[0] = 2;
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++)
          if (j || k) grid.cells[grid.goal + j * 20 + k] = 0;
  }
  return { grid, config: b, other: a, compare: true, lesson: lessons[i]![1] };
}
export function Learn() {
  const [index, setIndex] = useState(3);
  return (
    <>
      <section className="guide">
        <h3>Interactive experiments</h3>
        {lessons.map(([name, text], i) => (
          <Dialog.Close asChild key={name}>
            <button
              onClick={() => {
                const s = read();
                history.commit(s.grid);
                update({
                  ...experiment(i),
                  extra: [],
                  diff: false,
                  view: fit,
                  pin: -1,
                  hover: -1,
                  revision: s.revision + 1,
                  tool: "Wall",
                });
                run();
              }}
            >
              <span>
                <b>{name}</b>
                {text}
              </span>
              <ArrowUpRight />
            </button>
          </Dialog.Close>
        ))}
      </section>
      <section>
        <label>
          Algorithm guide
          <select value={index} onChange={(e) => setIndex(+e.target.value)}>
            {algorithms.map((v, i) => (
              <option key={v} value={i}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <p>{guide[index]![0]}</p>
        <div className="mono">{guide[index]![1]}</div>
        <p>
          V counts cells and E counts legal moves. All searches are complete on
          finite grids within the search budget.
        </p>
      </section>
    </>
  );
}
