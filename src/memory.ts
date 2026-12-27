/** What the browser remembers between visits. Private windows may refuse, and then the page only knows this visit. */
export class Memory {
  constructor(private readonly parcel: string) {}

  recall(key: string): string {
    try {
      return localStorage.getItem(`${this.parcel}-${key}`) ?? '';
    } catch {
      return '';
    }
  }

  keep(key: string, value: string): void {
    try {
      localStorage.setItem(`${this.parcel}-${key}`, value);
    } catch {
      return;
    }
  }
}
