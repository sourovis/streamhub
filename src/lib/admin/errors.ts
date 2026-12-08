export class AdminError extends Error {
  readonly status: number;

  constructor(
    message: string,
    status: number,
  ) {
    super(message);
    this.name = "AdminError";
    this.status = status;
  }
}
