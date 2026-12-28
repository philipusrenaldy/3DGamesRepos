import { BaseGameEngine, EngineCallbacks, GameCatalogItem, GameDefinition } from '@3dgames/shared';

export class GameRegistry {
  private definitions = new Map<string, GameDefinition>();
  private catalogItems = new Map<string, GameCatalogItem>();

  registerGame(definition: GameDefinition): void {
    this.definitions.set(definition.meta.id, definition);
    this.catalogItems.set(definition.meta.id, definition.meta);
  }

  registerComingSoon(meta: GameCatalogItem): void {
    if (this.definitions.has(meta.id)) {
      throw new Error(`Game '${meta.id}' sudah terdaftar sebagai game aktif.`);
    }
    this.catalogItems.set(meta.id, { ...meta, status: 'coming_soon' });
  }

  getGame(gameId: string): GameDefinition | undefined {
    return this.definitions.get(gameId);
  }

  listCatalog(): GameCatalogItem[] {
    return Array.from(this.catalogItems.values());
  }

  createEngine(gameId: string, tableId: string, callbacks: EngineCallbacks): BaseGameEngine {
    const def = this.definitions.get(gameId);
    if (!def) {
      throw new Error(`Game '${gameId}' belum terdaftar di GameRegistry.`);
    }
    return def.createEngine(tableId, callbacks);
  }
}
