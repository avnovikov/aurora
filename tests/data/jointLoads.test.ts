import { describe, expect, it } from "vitest";
import { EXERCISE_GRAPH, PLANNABLE_EXERCISES } from "../../src/data/exerciseGraph";
import { JOINT_LOAD_GROUPS, loadedJointsFor } from "../../src/data/jointLoads";

describe("joint loads (#446)", () => {
  it("gives every plannable move at least one loaded joint", () => {
    const unknown = PLANNABLE_EXERCISES.filter(({ joints }) => joints.length === 0).map(({ id, name }) => `${id} ${name}`);
    expect(unknown).toEqual([]);
  });

  it("lists each move once, and only moves in the Library", () => {
    const ids = JOINT_LOAD_GROUPS.flatMap((group) => group.ids);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    expect(ids.filter((id) => !EXERCISE_GRAPH[id])).toEqual([]);
  });

  it("names a source for every measured group", () => {
    expect(JOINT_LOAD_GROUPS.filter(({ basis, source }) => (basis === "measured") !== (source !== undefined))).toEqual([]);
  });

  it("adds to the entry's own joints, never drops one", () => {
    expect(loadedJointsFor("hf_33", ["wrist"])).toEqual(["wrist", "shoulder", "elbow", "lumbar"]);
    expect(loadedJointsFor("not_listed", ["knee"])).toEqual(["knee"]);
  });

  it.each([
    ["hf_33", ["shoulder", "elbow", "wrist"]],
    ["hf_58", ["shoulder", "elbow"]],
    ["hf_71", ["hip", "knee", "ankle"]],
    ["hf_108", ["lumbar", "shoulder"]],
  ])("knows what the elite move %s loads", (id, joints) => {
    expect(EXERCISE_GRAPH[id]!.joints).toEqual(expect.arrayContaining(joints));
  });
});
