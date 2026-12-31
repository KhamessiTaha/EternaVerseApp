import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { getUserUniverses, deleteUniverse } from "../api/universeApi";
import { Button, Alert } from "../components/ui/primitives";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { useToast } from "../components/ui/ToastProvider";
import { AchievementsPanel } from "../components/ui/AchievementsPanel";
import { HangarPanel } from "../components/ui/HangarPanel";
import { countWords, yearsPhrase } from "../components/game/ui/hudCopy";

const DIFFICULTY_COLOR = {
  Beginner: 'text-oiii',
  Intermediate: 'text-sodium',
  Advanced: 'text-halpha',
};

const STATUS_CONFIG = {
  running: { color: 'text-star-2', text: 'running' },
  paused: { color: 'text-sodium', text: 'paused' },
  ended: { color: 'text-star-3', text: 'ended' },
  default: { color: 'text-star-3', text: 'status unknown' },
};

const READINGS = [
  { label: "Running universes", key: 'activeUniverses' },
  { label: "Galaxies", key: 'totalGalaxies' },
  { label: "Civilizations", key: 'totalCivs' },
  { label: "Average stability", key: 'avgStability' },
];

const stabilityColor = (stability) => {
  if (stability > 70) return 'text-oiii';
  if (stability > 40) return 'text-sodium';
  return 'text-halpha';
};

// A reading: a quiet label over a large, light number.
const Reading = ({ label, value, valueClass = 'text-star' }) => (
  <div>
    <p className="font-cond text-[15px] text-star-2">{label}</p>
    <p className={`font-serif font-light text-[30px] leading-tight tabular-nums ${valueClass}`}>{value}</p>
  </div>
);

const StatsOverview = React.memo(({ universes }) => {
  const stats = useMemo(() => {
    const totalGalaxies = universes.reduce((sum, u) => sum + (u.currentState?.galaxyCount || 0), 0);
    const totalCivs = universes.reduce((sum, u) => sum + (u.currentState?.civilizationCount || 0), 0);
    const activeUniverses = universes.filter(u => u.status === 'running').length;
    const avgStability = universes.length > 0
      ? universes.reduce((sum, u) => sum + (u.currentState?.stabilityIndex || 0), 0) / universes.length
      : 0;

    return {
      totalGalaxies: countWords(totalGalaxies),
      totalCivs: totalCivs.toLocaleString('en-US'),
      activeUniverses,
      avgStability: `${Math.round(avgStability * 100)}%`
    };
  }, [universes]);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-10 gap-y-6 mb-12">
      {READINGS.map((r) => <Reading key={r.key} label={r.label} value={stats[r.key]} />)}
    </div>
  );
});
StatsOverview.displayName = 'StatsOverview';

// A small inline reading used inside a universe row.
const RowReading = ({ label, value, valueClass = 'text-star', width }) => (
  <div style={{ width }}>
    <p className="font-cond text-[13px] text-star-3">{label}</p>
    <p className={`font-cond text-[16px] tabular-nums ${valueClass}`}>{value}</p>
  </div>
);

const UniverseRow = React.memo(({ universe, onRequestDelete, onView, isDeleting }) => {
  const handleDelete = useCallback(() => onRequestDelete(universe), [universe, onRequestDelete]);

  const status = STATUS_CONFIG[universe.status?.toLowerCase()] || STATUS_CONFIG.default;
  const stability = (universe.currentState?.stabilityIndex || 0) * 100;
  const age = universe.currentState?.age || 0;
  const galaxyCount = universe.currentState?.galaxyCount || 0;
  const starCount = universe.currentState?.starCount || 0;
  const civCount = universe.currentState?.civilizationCount || 0;

  return (
    <li className="py-5 border-t border-hair flex flex-wrap items-center gap-x-10 gap-y-4">
      <div className="flex-1 min-w-[220px]">
        <h3 className="font-serif text-[23px] text-star truncate">{universe.name}</h3>
        <p className="font-cond text-[15px]">
          <span className={DIFFICULTY_COLOR[universe.difficulty] || 'text-star-3'}>{universe.difficulty || 'No difficulty'}</span>
          <span className={status.color}>, {status.text}</span>
        </p>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <RowReading width={76} label="Stability" value={`${Math.round(stability)}%`} valueClass={stabilityColor(stability)} />
        <RowReading width={132} label="Age" value={age > 0 ? yearsPhrase(age) : 'Not yet begun'} />
        <RowReading width={104} label="Galaxies" value={countWords(galaxyCount)} />
        <RowReading width={124} label="Stars" value={countWords(starCount)} />
        <RowReading width={84} label="Civilizations" value={civCount.toLocaleString('en-US')} />
      </div>

      <div className="flex items-center gap-4">
        <Button onClick={onView} className="px-5 py-2">
          Enter
        </Button>
        <button
          onClick={handleDelete}
          disabled={isDeleting}
          className="font-cond text-[15px] text-star-2 hover:text-halpha transition-colors disabled:opacity-40 focus-visible:outline focus-visible:outline-1 focus-visible:outline-hbeta"
          aria-label={`Delete ${universe.name}`}
        >
          {isDeleting ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </li>
  );
});
UniverseRow.displayName = 'UniverseRow';

const LoadingState = () => (
  <div className="min-h-screen bg-space flex items-center justify-center">
    <p className="font-serif italic text-[18px] text-star-2 animate-pulse">Opening your universes…</p>
  </div>
);

const EmptyState = React.memo(({ hasFilters, onCreateClick }) => (
  <div className="py-16 border-t border-hair">
    <p className="font-serif text-[30px] text-star mb-2">
      {hasFilters ? 'No universe matches these filters' : 'No universes yet'}
    </p>
    <p className="font-cond text-[16px] text-star-2 mb-6">
      {hasFilters
        ? 'Change the filters above to see the rest.'
        : 'Start one: pick a seed and a difficulty, and watch it begin.'}
    </p>
    {!hasFilters && (
      <Button onClick={onCreateClick}>
        Start a universe
      </Button>
    )}
  </div>
));
EmptyState.displayName = 'EmptyState';

const selectClass = "bg-space border border-star/20 rounded px-3 py-2 focus:outline-none focus:border-star/60 transition-colors font-cond text-[16px] text-star";

const Dashboard = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const [universes, setUniverses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sortBy, setSortBy] = useState('name');
  const [filterDifficulty, setFilterDifficulty] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null); // universe awaiting confirmation
  const [deletingId, setDeletingId] = useState(null);
  const [isAchievementsOpen, setIsAchievementsOpen] = useState(false);
  const [isHangarOpen, setIsHangarOpen] = useState(false);

  const fetchUniverses = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getUserUniverses();
      setUniverses(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to fetch universes:", err);
      setError(err.response?.data?.message || "Could not load your universes. Refresh to try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUniverses();
  }, [fetchUniverses]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchUniverses();
    setIsRefreshing(false);
  }, [fetchUniverses]);

  const confirmDelete = useCallback(async () => {
    const target = pendingDelete;
    if (!target) return;
    setPendingDelete(null);
    setDeletingId(target._id);
    try {
      await deleteUniverse(target._id);
      setUniverses(prev => prev.filter((u) => u._id !== target._id));
      setError(null);
      toast(`Deleted ${target.name}`, 'success');
    } catch (err) {
      console.error("Failed to delete universe:", err);
      toast(err.response?.data?.message || "Could not delete the universe. Try again.", 'error');
    } finally {
      setDeletingId(null);
    }
  }, [pendingDelete, toast]);

  const handleViewUniverse = useCallback((id) => {
    navigate(`/gameplay/${id}`);
  }, [navigate]);

  const handleCreateUniverse = useCallback(() => {
    navigate("/universe-creation");
  }, [navigate]);

  const sortedAndFilteredUniverses = useMemo(() => {
    let filtered = universes;

    if (filterDifficulty !== 'all') {
      filtered = filtered.filter(u => u.difficulty === filterDifficulty);
    }

    if (filterStatus !== 'all') {
      filtered = filtered.filter(u => u.status === filterStatus);
    }

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'age':
          return (b.currentState?.age || 0) - (a.currentState?.age || 0);
        case 'galaxies':
          return (b.currentState?.galaxyCount || 0) - (a.currentState?.galaxyCount || 0);
        case 'civilizations':
          return (b.currentState?.civilizationCount || 0) - (a.currentState?.civilizationCount || 0);
        case 'stability':
          return (b.currentState?.stabilityIndex || 0) - (a.currentState?.stabilityIndex || 0);
        case 'status':
          return (a.status || '').localeCompare(b.status || '');
        default:
          return a.name.localeCompare(b.name);
      }
    });
  }, [universes, sortBy, filterDifficulty, filterStatus]);

  const hasActiveFilters = filterDifficulty !== 'all' || filterStatus !== 'all';

  if (loading) {
    return <LoadingState />;
  }

  return (
    <div className="min-h-screen bg-space text-star py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6 mb-10">
          <div>
            <h1 className="font-serif text-[40px] leading-tight text-star">Your universes</h1>
            <p className="font-cond text-[16px] text-star-3">
              {universes.length} {universes.length === 1 ? 'universe' : 'universes'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="ghost" onClick={handleRefresh} disabled={isRefreshing}>
              {isRefreshing ? 'Refreshing…' : 'Refresh'}
            </Button>
            <Button variant="secondary" onClick={() => setIsHangarOpen(true)}>
              Hangar
            </Button>
            <Button variant="secondary" onClick={() => setIsAchievementsOpen(true)}>
              Achievements
            </Button>
            <Button onClick={handleCreateUniverse}>
              Start a universe
            </Button>
          </div>
        </div>

        <AchievementsPanel isOpen={isAchievementsOpen} onClose={() => setIsAchievementsOpen(false)} />
        <HangarPanel isOpen={isHangarOpen} onClose={() => setIsHangarOpen(false)} />

        {universes.length > 0 && <StatsOverview universes={universes} />}

        {error && (
          <div className="mb-6">
            <Alert>{error}</Alert>
          </div>
        )}

        {universes.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className={selectClass} aria-label="Sort universes">
              <option value="name">Sort by name</option>
              <option value="age">Sort by age</option>
              <option value="galaxies">Sort by galaxies</option>
              <option value="civilizations">Sort by civilizations</option>
              <option value="stability">Sort by stability</option>
              <option value="status">Sort by status</option>
            </select>

            <select value={filterDifficulty} onChange={(e) => setFilterDifficulty(e.target.value)} className={selectClass} aria-label="Filter by difficulty">
              <option value="all">Every difficulty</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>

            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className={selectClass} aria-label="Filter by status">
              <option value="all">Every status</option>
              <option value="running">Running</option>
              <option value="paused">Paused</option>
              <option value="ended">Ended</option>
            </select>
          </div>
        )}

        {sortedAndFilteredUniverses.length === 0 ? (
          <EmptyState hasFilters={hasActiveFilters} onCreateClick={handleCreateUniverse} />
        ) : (
          <ul className="border-b border-hair">
            {sortedAndFilteredUniverses.map((universe) => (
              <UniverseRow
                key={universe._id}
                universe={universe}
                onRequestDelete={setPendingDelete}
                onView={() => handleViewUniverse(universe._id)}
                isDeleting={deletingId === universe._id}
              />
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={!!pendingDelete}
        danger
        title={`Delete ${pendingDelete?.name}?`}
        message="Its history, discoveries and civilizations will be erased for good."
        confirmLabel="Delete universe"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};

export default Dashboard;
