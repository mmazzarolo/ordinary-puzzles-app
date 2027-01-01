// A JS-side change wins over all gestures queued before it. Ordinary
// acknowledgements must leave newer gestures on the same board alone.
export function needsSync(local, revision, epoch) {
  return (
    epoch > local.epoch || (epoch === local.epoch && revision > local.revision)
  );
}
