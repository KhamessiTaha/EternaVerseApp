export class MinimapSystem {
  constructor(scene) {
    this.scene = scene;
  }

  update(player, currentChunk, loadedChunks, anomalySystem, civMarkers = [], eventMarkers = []) {
    if (this.scene.onMinimapUpdate) {
      this.scene.onMinimapUpdate({
        player: {
          x: player.x,
          y: player.y,
          rotation: player.rotation
        },
        currentChunk: {
          chunkX: currentChunk.chunkX,
          chunkY: currentChunk.chunkY
        },
        loadedChunks: this.formatLoadedChunks(loadedChunks),
        anomalies: this.formatAnomalies(loadedChunks, anomalySystem),
        civs: civMarkers,
        events: eventMarkers
        // Radar pixel size is a device setting rendered client-side by
        // MinimapPanel (see settings.js MINIMAP_SIZES), not scene state.
      });
    }
  }

  formatLoadedChunks(loadedChunks) {
    if (!loadedChunks) return {};
    
    const formatted = {};
    loadedChunks.forEach((chunk, key) => {
      formatted[key] = {
        chunkX: Math.floor(key.split(':')[0]),
        chunkY: Math.floor(key.split(':')[1])
      };
    });
    
    return formatted;
  }

  formatAnomalies(loadedChunks, anomalySystem) {
    return (anomalySystem?.all(loadedChunks) ?? [])
      .filter((a) => a.visual)
      .map(({ x, y, severity, awake }) => ({ x, y, severity, awake }));
  }
  updatePosition(x, y) {
  }

  destroy() {
  
  }
}