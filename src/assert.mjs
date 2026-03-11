export function assert (condition, message) {
  if (!condition) throw new SyntaxError(message ?? 'Invalid charater')
}
