export class ProvideMusic {
  id = "";
  label = "";

  async search() {
    throw new Error(`${this.constructor.name} must implement search(query)`);
  }

  async featured() {
    throw new Error(`${this.constructor.name} must implement featured()`);
  }
}
