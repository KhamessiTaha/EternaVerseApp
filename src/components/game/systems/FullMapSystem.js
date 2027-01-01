export class FullMapSystem {
  constructor(scene) {
    this.scene = scene;
  }

  render(player, currentChunk, loadedChunks, anomalySystem, resolvedAnomalies, civMarkers = [], eventMarkers = [], hunt = null) {
    // Just send data to React
    if (this.scene.onFullMapUpdate) {
      this.scene.onFullMapUpdate({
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
        anomalies: this.formatActiveAnomalies(loadedChunks, anomalySystem),
        resolvedAnomalies: this.formatResolvedAnomalies(loadedChunks, resolvedAnomalies),
        civs: civMarkers,
        events: eventMarkers,
        hunt, // The Hunt: charted sectors, Wonders found, the last sweep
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

  // Every anomaly the player could see: field ones in loaded chunks, stored
  // ones whose chunk is loaded (AnomalySystem.all).
  formatActiveAnomalies(loadedChunks, anomalySystem) {
    return (anomalySystem?.all(loadedChunks) ?? [])
      .filter((a) => a.visual)
      .map(({ x, y, severity, awake }) => ({ x, y, severity, awake }));
  }
  formatResolvedAnomalies(loadedChunks, resolvedAnomalies) {
    const resolved = [];
    
    // Collect sealed field anomalies from loaded chunks
    if (loadedChunks) {
      loadedChunks.forEach((chunk) => {
        if (chunk.anomalies && Array.isArray(chunk.anomalies)) {
          chunk.anomalies.forEach(anomaly => {
            if (anomaly.resolved) {
              resolved.push({
                x: anomaly.x,
                y: anomaly.y,
                severity: anomaly.severity,
                awake: false
              });
            }
          });
        }
      });
    }
    
    // Stored (awake) anomalies leave the roster once sealed, so only field
    // ones show as resolved marks.
    
    return resolved;
  }

  toggle() {
    // Map toggle is now handled by React
  }

  updatePosition(x, y, w, h) {
    // No longer needed - React handles positioning
  }

  destroy() {
    // Nothing to destroy
  }
}