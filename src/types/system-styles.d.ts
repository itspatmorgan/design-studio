declare module 'virtual:studio-system-styles' {
  /** Where each prototype system's stylesheet is, by theme class. Empty when the page's own styles hold them all. */
  const urls: Record<string, string>;
  export default urls;
}
