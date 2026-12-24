/** Story 14.6: the turrets' pictures, baked off the main thread (`sheetBakeWorker.ts`). */
import { serveSheetBake, type BakeScope } from "./sheetBakeWorker";
import { turretPictureSteps, type TurretSheetCode } from "./turretFrames";

serveSheetBake(self as unknown as BakeScope<TurretSheetCode>, turretPictureSteps);
