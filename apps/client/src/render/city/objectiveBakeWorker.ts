/** Story 14.5: the side objectives' pictures, baked off the main thread (`sheetBakeWorker.ts`). */
import type { ObjectiveCode } from "../objectivePlan";
import { objectivePictureSteps } from "./objectiveFrames";
import { serveSheetBake, type BakeScope } from "./sheetBakeWorker";

serveSheetBake(self as unknown as BakeScope<ObjectiveCode>, objectivePictureSteps);
