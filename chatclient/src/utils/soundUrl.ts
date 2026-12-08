// The app is served under the Vite base ('/webchat/'), so public assets must not use root-absolute paths.
export function soundUrl(fileName: string): string {
  return `${import.meta.env.BASE_URL}sounds/${fileName}`;
}
