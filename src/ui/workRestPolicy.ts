/**
 * Work rest always keeps 5→1 (#340). Hold seconds tick on the work screen;
 * skipping rest counts before holds made later sets feel like no countdown.
 */
export function workRestTimedNext(): boolean {
  return false;
}
