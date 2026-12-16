import { expect, type APIRequestContext } from "@playwright/test";
import type { SignedInUser } from "./UserController.types";

// Captured in docs/network/student-flow.unique.har: JSON POSTs return 200.
// The request context retains the session cookie from sign-in.
export class UserController {
  constructor(
    private readonly request: APIRequestContext,
    private readonly origin: string,
  ) {}

  async loginAsUser(email: string, password: string): Promise<SignedInUser> {
    const response = await this.request.post("/api/auth/sign-in", {
      headers: { Origin: this.origin },
      data: { email, password },
      maxRedirects: 0,
    });
    expect(response.status(), "API sign-in failed").toBe(200);
    const body = (await response.json()) as { user: SignedInUser };
    expect(body.user, "Signed-in user").toEqual(
      expect.objectContaining({
        id: expect.any(String),
        name: expect.any(String),
        email: email.trim().toLowerCase(),
        role: expect.stringMatching(/^(ADMIN|STUDENT)$/),
      }),
    );
    return body.user;
  }

  async logout(): Promise<void> {
    const response = await this.request.post("/api/auth/sign-out", {
      headers: { Origin: this.origin },
      data: {},
      maxRedirects: 0,
    });
    expect(response.status(), "API sign-out failed").toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  }
}
