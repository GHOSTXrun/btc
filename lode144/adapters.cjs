const { H0, MINES } = require('./rules.cjs');

// Implementations return source-keyed records in the shapes below. Amounts and
// work-unit counts cross the boundary as base-10 strings (or null while pending).
function simulationAdapters() {
  const record = (sourceId, fields) => ({ sourceId, status: 'confirmed', ...fields });
  return {
    clock(seasonId, roundId) {
      return record(seasonId + ':clock:' + roundId, {
        height: H0 + 144 * roundId, hash: 'simulated-' + (H0 + 144 * roundId),
      });
    },
    treasury(seasonId, mineId, roundId) {
      const cfg = MINES[mineId];
      return record([seasonId, mineId, roundId, 'treasury'].join(':'), {
        fee: String(cfg.fee), rent: String(cfg.rent),
      });
    },
    work(seasonId, mineId, roundId) {
      return record([seasonId, mineId, roundId, 'work'].join(':'), {
        units: String(MINES[mineId].work), unitsPerPoint: '1',
      });
    },
    income(seasonId, mineId, roundId) {
      return record([seasonId, mineId, roundId, 'income'].join(':'), {
        net: String(MINES[mineId].net),
      });
    },
    snapshot(seasonId, mineId, roundId) {
      return record([seasonId, mineId, roundId, 'snapshot'].join(':'), {
        positions: MINES[mineId].weights.map((weight, i) => ({
          positionId: mineId + '-' + ['A', 'B'][i], weight: String(weight), chain: 'simulation',
        })),
      });
    },
    payment(allocationId, amount) {
      return { sourceId: 'simulation:' + allocationId, amount: String(amount), status: 'simulated_due' };
    },
  };
}

module.exports = { simulationAdapters };
