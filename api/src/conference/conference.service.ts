import { Inject, Injectable } from "@nestjs/common";

import { DB, type Database } from "../db/database.ts";
import { ConferenceEngine } from "./engine.ts";

export type { Actor, Executor, IssueInput, LinkHandler, Module, SubjectCoverage } from "./engine.ts";

/** The engine as a Nest provider (`engine.ts`). */
@Injectable()
export class ConferenceService extends ConferenceEngine {
  constructor(@Inject(DB) db: Database) {
    super(db);
  }
}
