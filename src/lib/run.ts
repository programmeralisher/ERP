import { toast } from "sonner";
import { errorMessage } from "./auth";

/** Runs an action and reports the outcome as a toast. */
export const run = (task: Promise<unknown>, done?: string) =>
  task
    .then(() => done && toast.success(done))
    .catch((err) => toast.error(errorMessage(err, "That did not work.")));
