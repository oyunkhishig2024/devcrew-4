/** What the browser needs to know about a workspace and the signed-in user. */
export type WorkspaceSummary = {
  id: number;
  name: string;
  icon: string;
  iconSrc?: string;
  repoFullName: string;
  repoUrl: string;
};

export type UserSummary = {
  name: string | null;
  email: string;
  image: string | null;
};
