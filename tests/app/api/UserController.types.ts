export interface SignedInUser {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "STUDENT";
}
