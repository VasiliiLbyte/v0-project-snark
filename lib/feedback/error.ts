export class FeedbackError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}
