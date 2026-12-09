import { EventModel, SpaceModel, UserModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("Deterministic Seed Script per Trento (Epica 0.2)", () => {
  beforeAll(async () => {
    await startInMemoryReplicaSet();
  }, 30000);

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("popola utenti, locali sfitti e pop-up attivi ed è idempotente su esecuzioni ripetute", async () => {
    const firstRun = await runDeterministicSeed();
    expect(firstRun.users).toBe(6);
    expect(firstRun.spaces).toBe(3);
    expect(firstRun.events).toBe(1);

    const secondRun = await runDeterministicSeed();
    expect(secondRun.users).toBe(6);
    expect(secondRun.spaces).toBe(3);
    expect(secondRun.events).toBe(1);

    const admin = await UserModel.findOne({ email: "admin@trentoviva.it" });
    expect(admin).not.toBeNull();

    const freeSpaces = await SpaceModel.find({ status: "FREE" });
    expect(freeSpaces).toHaveLength(2);

    const activeEvents = await EventModel.find({ isPublished: true });
    expect(activeEvents).toHaveLength(1);
  });
});
