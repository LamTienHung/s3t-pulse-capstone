// Augment Express Request with the verified Firebase user (set by auth middleware)
export interface AuthUser {
  uid: string;
  email: string | null;
  name: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}