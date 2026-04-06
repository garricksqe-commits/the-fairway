import { useState, useEffect, ReactNode } from 'react';
import {
  Calendar,
  Clock,
  Users,
  Trash2,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Camera,
  ArrowRight,
  UserPlus,
  CheckCircle2,
  Edit2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Screen, Player, BookingState, SubmitStatus, FutureBooking } from './types';

const DEFAULT_PLAYERS: Player[] = [
  { id: '1', name: 'Julian Daniels', initials: 'JD', mobile: '+1 555-0100', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200&h=200' },
  { id: '2', name: 'Marcus Sterling', initials: 'MS', mobile: '+1 555-0102', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&q=80&w=200&h=200' },
  { id: '3', name: 'Eleanor Vance', initials: 'EV', mobile: '+1 555-0101', avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&q=80&w=200&h=200' },
];

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<Screen>('booking');

  // Players list — persisted to localStorage so they survive a page reload
  const [players, setPlayers] = useState<Player[]>(() =>
    loadFromStorage('fairway-players', DEFAULT_PLAYERS)
  );

  // Selected players — also persisted
  const [selectedPlayers, setSelectedPlayers] = useState<Player[]>(() => {
    const saved = loadFromStorage<Player[]>('fairway-selected-players', []);
    if (saved.length > 0) return saved;
    const allPlayers = loadFromStorage('fairway-players', DEFAULT_PLAYERS);
    return allPlayers.slice(0, 2);
  });

  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>('idle');
  const [submitMessage, setSubmitMessage] = useState<string>('');

  const [booking, setBooking] = useState<BookingState>({
    date: 'Wed, Apr 14',
    dateISO: '2026-04-14',
    startTime: '07:00 AM',
    endTime: '11:00 AM',
    tee: 'Tee 1',
    players: selectedPlayers,
  });

  // Persist players list whenever it changes
  useEffect(() => {
    localStorage.setItem('fairway-players', JSON.stringify(players));
  }, [players]);

  // Persist selected players whenever they change
  useEffect(() => {
    localStorage.setItem('fairway-selected-players', JSON.stringify(selectedPlayers));
  }, [selectedPlayers]);

  // Keep booking.players in sync with selectedPlayers
  useEffect(() => {
    setBooking(prev => ({ ...prev, players: selectedPlayers }));
  }, [selectedPlayers]);

  const navigateTo = (screen: Screen, player?: Player) => {
    if (player) setEditingPlayer(player);
    else setEditingPlayer(null);
    setCurrentScreen(screen);
  };

  const goBack = () => {
    if (currentScreen === 'add-player' || currentScreen === 'edit-player') {
      setCurrentScreen('manage-players');
    } else {
      setCurrentScreen('booking');
    }
  };

  const togglePlayerSelection = (player: Player) => {
    setSelectedPlayers(prev => {
      const isSelected = prev.find(p => p.id === player.id);
      if (isSelected) return prev.filter(p => p.id !== player.id);
      if (prev.length >= 4) return prev;
      return [...prev, player];
    });
  };

  const removePlayerFromBooking = (id: string) => {
    setSelectedPlayers(prev => prev.filter(p => p.id !== id));
  };

  const deletePlayerFromList = (id: string) => {
    setPlayers(prev => prev.filter(p => p.id !== id));
    setSelectedPlayers(prev => prev.filter(p => p.id !== id));
  };

  const savePlayer = (name: string, mobile: string) => {
    if (editingPlayer) {
      const updated = { ...editingPlayer, name, mobile };
      setPlayers(prev => prev.map(p => p.id === editingPlayer.id ? updated : p));
      setSelectedPlayers(prev => prev.map(p => p.id === editingPlayer.id ? updated : p));
    } else {
      const newPlayer: Player = {
        id: Math.random().toString(36).substr(2, 9),
        name,
        mobile,
        initials: name.split(' ').map(n => n[0]).join('').toUpperCase(),
      };
      setPlayers(prev => [...prev, newPlayer]);
    }
    setCurrentScreen('manage-players');
  };

  const handleSubmit = async () => {
    if (booking.players.length === 0) return;
    setSubmitStatus('loading');
    setSubmitMessage('');
    try {
      const response = await fetch('/api/submit-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateISO: booking.dateISO,
          date: booking.date,
          startTime: booking.startTime,
          endTime: booking.endTime,
          tee: booking.tee,
          players: booking.players.map(p => ({ name: p.name, mobile: p.mobile })),
        }),
      });
      const data = await response.json();
      if (data.success) {
        setSubmitStatus('success');
        setSubmitMessage(data.message || 'Booking request saved!');
      } else {
        setSubmitStatus('error');
        setSubmitMessage(data.error || 'Failed to save booking.');
      }
    } catch {
      setSubmitStatus('error');
      setSubmitMessage('Could not connect to the booking server. Make sure the app is running with npm run dev.');
    }
    setTimeout(() => setSubmitStatus('idle'), 5000);
  };

  return (
    <div className="min-h-screen bg-surface">
      <AnimatePresence mode="wait">
        {currentScreen === 'booking' && (
          <BookingScreen
            key="booking"
            booking={booking}
            setBooking={setBooking}
            onManagePlayers={() => navigateTo('manage-players')}
            onRemovePlayer={removePlayerFromBooking}
            onSubmit={handleSubmit}
            submitStatus={submitStatus}
            submitMessage={submitMessage}
            onViewBookings={() => navigateTo('future-bookings')}
          />
        )}
        {currentScreen === 'manage-players' && (
          <ManagePlayersScreen
            key="manage"
            players={players}
            selectedPlayers={selectedPlayers}
            onToggleSelection={togglePlayerSelection}
            onBack={goBack}
            onAddPlayer={() => navigateTo('add-player')}
            onEditPlayer={(p) => navigateTo('edit-player', p)}
            onDeletePlayer={deletePlayerFromList}
            onConfirm={() => setCurrentScreen('booking')}
          />
        )}
        {(currentScreen === 'add-player' || currentScreen === 'edit-player') && (
          <PlayerFormScreen
            key="form"
            player={editingPlayer}
            onBack={goBack}
            onSave={savePlayer}
            isEdit={currentScreen === 'edit-player'}
          />
        )}
        {currentScreen === 'future-bookings' && (
          <FutureBookingsScreen
            key="future-bookings"
            onBack={() => setCurrentScreen('booking')}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function Header({ title, leftAction, rightAction }: { title: string; leftAction?: ReactNode; rightAction?: ReactNode }) {
  return (
    <header className="fixed top-0 w-full z-50 glass-effect">
      <div className="flex items-center justify-between px-6 py-4" style={{ maxWidth: '1280px', margin: '0 auto' }}>
        <div className="flex items-center gap-4">
          {leftAction || <div className="w-10 h-10 rounded-full bg-surface-container-highest" />}
        </div>
        {title !== 'The Fairway' && <h1 className="font-headline tracking-tight font-bold text-2xl text-primary">{title}</h1>}
        <div className="flex items-center gap-4 pr-2">
          {rightAction || <div className="w-6" />}
        </div>
      </div>
    </header>
  );
}

function BookingScreen({
  booking,
  setBooking,
  onManagePlayers,
  onRemovePlayer,
  onSubmit,
  submitStatus,
  submitMessage,
  onViewBookings,
}: {
  booking: BookingState;
  setBooking: (b: BookingState) => void;
  onManagePlayers: () => void;
  onRemovePlayer: (id: string) => void;
  onSubmit: () => void;
  submitStatus: SubmitStatus;
  submitMessage: string;
  onViewBookings: () => void;
  key?: string;
}) {
  const [viewDate, setViewDate] = useState(new Date(2026, 3, 12));

  const getDays = (startDate: Date) => {
    const days = [];
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      days.push({ name: dayNames[d.getDay()], date: d.getDate().toString(), fullDate: d });
    }
    return days;
  };

  const visibleDays = getDays(viewDate);
  const currentMonth = viewDate.toLocaleString('default', { month: 'long', year: 'numeric' });

  const navigateWeek = (direction: number) => {
    const newDate = new Date(viewDate);
    newDate.setDate(viewDate.getDate() + direction * 7);
    setViewDate(newDate);
  };

  const timeOptions: string[] = [];
  for (let hour = 7; hour <= 18; hour++) {
    for (let min = 0; min < 60; min += 15) {
      if (hour === 18 && min > 0) break;
      const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
      const ampm = hour >= 12 ? 'PM' : 'AM';
      timeOptions.push(`${displayHour.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')} ${ampm}`);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="pt-24 pb-32 px-6 max-w-5xl mx-auto"
    >
      <Header
        title="The Fairway"
        leftAction={
          <button
            onClick={onViewBookings}
            style={{ background: '#001d0e', color: '#ffffff', padding: '8px 14px', borderRadius: '8px', fontWeight: 'bold', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', border: 'none', whiteSpace: 'nowrap' }}
          >
            <Calendar style={{ width: '15px', height: '15px' }} />
            View Pending Bookings
          </button>
        }
      />

      <section className="mb-12">
        <span className="font-sans text-secondary uppercase tracking-[0.2em] text-[10px] font-bold block mb-2">Reservation</span>
        <h2 className="font-headline text-5xl md:text-7xl font-extrabold text-primary tracking-tighter leading-none mb-6">
          Lazy Golf Booking
        </h2>
        <p className="text-on-surface-variant max-w-md text-lg leading-relaxed">
          Custom booking solution for the Wednesday Golf Mafia
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-7 space-y-12">
          {/* Date Selection */}
          <div>
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-headline text-xl font-bold text-primary flex items-center gap-2">
                <Calendar className="w-5 h-5 text-secondary" />
              </h3>
              <div className="flex items-center gap-4">
                <span className="font-headline font-bold text-primary">{currentMonth}</span>
                <div className="flex gap-1">
                  <button onClick={() => navigateWeek(-1)} className="p-1 hover:bg-surface-container rounded-full transition-colors">
                    <ChevronLeft className="w-5 h-5 text-primary" />
                  </button>
                  <button onClick={() => navigateWeek(1)} className="p-1 hover:bg-surface-container rounded-full transition-colors">
                    <ChevronRight className="w-5 h-5 text-primary" />
                  </button>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-2">
              {visibleDays.map((day) => {
                const dateStr = day.fullDate.toLocaleDateString('default', { weekday: 'short', month: 'short', day: 'numeric' });
                const isSelected = booking.date === dateStr;
                return (
                  <button
                    key={`${day.name}-${day.date}`}
                    onClick={() => {
                      const iso = day.fullDate.toISOString().split('T')[0];
                      setBooking({ ...booking, date: dateStr, dateISO: iso });
                    }}
                    className={`flex flex-col items-center p-3 rounded-sm transition-all ${
                      isSelected
                        ? 'bg-surface-container-highest text-primary ring-1 ring-primary/20'
                        : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    <span className="text-[10px] uppercase font-bold tracking-widest mb-1">{day.name}</span>
                    <span className="font-headline font-bold">{day.date}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time & Tee */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h3 className="font-headline text-xl font-bold text-primary mb-6 flex items-center gap-2">
                <Clock className="w-5 h-5 text-secondary" />
                Time Window
              </h3>
              <div className="flex items-center gap-4">
                <div className="flex-1 bg-surface-container-low p-4 border-b-2 border-primary">
                  <label className="block text-xs uppercase font-bold text-on-surface-variant mb-1">From</label>
                  <select
                    value={booking.startTime}
                    onChange={(e) => setBooking({ ...booking, startTime: e.target.value })}
                    className="w-full bg-transparent border-none p-0 font-headline font-bold text-xl text-primary focus:ring-0 cursor-pointer appearance-none"
                  >
                    {timeOptions.map(t => <option key={t} value={t} className="bg-surface text-primary">{t}</option>)}
                  </select>
                </div>
                <div className="flex-1 bg-surface-container-low p-4 border-b-2 border-primary">
                  <label className="block text-xs uppercase font-bold text-on-surface-variant mb-1">Until</label>
                  <select
                    value={booking.endTime}
                    onChange={(e) => setBooking({ ...booking, endTime: e.target.value })}
                    className="w-full bg-transparent border-none p-0 font-headline font-bold text-xl text-primary focus:ring-0 cursor-pointer appearance-none"
                  >
                    {timeOptions.map(t => <option key={t} value={t} className="bg-surface text-primary">{t}</option>)}
                  </select>
                </div>
              </div>
            </div>
            <div>
              <div className="h-8 mb-6" />
              <div className="flex bg-surface-container-low p-1 rounded-sm">
                {(['Tee 1', 'Tee 10', 'Any'] as const).map((tee) => (
                  <button
                    key={tee}
                    onClick={() => setBooking({ ...booking, tee })}
                    className={`flex-1 py-3 text-sm font-bold transition-all rounded-sm ${
                      booking.tee === tee
                        ? 'bg-surface-container-lowest text-primary shadow-sm'
                        : 'text-on-surface-variant hover:text-primary'
                    }`}
                  >
                    {tee}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Player Roster */}
          <div>
            <h3 className="font-headline text-xl font-bold text-primary mb-6 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Users className="w-5 h-5 text-secondary" />
                Player Roster
              </span>
              <span className="text-xs text-on-surface-variant font-medium">1-4 Players Max</span>
            </h3>
            <div className="space-y-4">
              {booking.players.map((player) => (
                <div key={player.id} className="flex items-center justify-between p-5 bg-surface-container-lowest rounded-lg group">
                  <div className="flex items-center gap-4">
                    {player.avatar ? (
                      <img src={player.avatar} alt={player.name} className="w-12 h-12 rounded-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-primary-container flex items-center justify-center text-on-primary-container font-headline font-bold">
                        {player.initials}
                      </div>
                    )}
                    <p className="font-headline font-bold text-primary">{player.name}</p>
                  </div>
                  <button onClick={() => onRemovePlayer(player.id)} className="p-2 text-outline-variant hover:text-primary transition-colors">
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              ))}
              {booking.players.length < 4 && (
                <button
                  onClick={onManagePlayers}
                  className="w-full flex items-center gap-4 p-5 bg-surface-container-lowest rounded-lg border-2 border-dashed border-outline-variant hover:border-primary transition-all group"
                >
                  <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center text-outline group-hover:text-primary transition-colors">
                    <Plus className="w-6 h-6" />
                  </div>
                  <span className="font-headline font-bold text-outline-variant group-hover:text-primary transition-colors">Add Player</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Summary Card */}
        <div className="lg:col-span-5">
          <div className="sticky top-32">
            <div className="bg-surface-container-lowest rounded-xl overflow-hidden shadow-[0_32px_64px_-12px_rgba(25,28,28,0.06)]">
              <div className="h-64 relative">
                <img
                  src="https://images.unsplash.com/photo-1587174486073-ae5e5cff23aa?auto=format&fit=crop&q=80&w=800"
                  alt="Remuera Golf Course"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-primary/80 to-transparent" />
                <div className="absolute bottom-6 left-6 right-6">
                  <h4 className="font-headline text-3xl font-extrabold text-on-primary tracking-tight">Remuera Golf Course</h4>
                  <p className="text-on-primary/80 text-xs uppercase tracking-widest mt-1">— Parklands 6,741 metres</p>
                </div>
              </div>
              <div className="p-8 space-y-8">
                <div className="space-y-4 pt-8 border-t border-surface-container">
                  <div className="flex justify-between text-base">
                    <span className="text-on-surface-variant">Date</span>
                    <span className="font-bold text-primary">{booking.date}</span>
                  </div>
                  <div className="flex justify-between text-base">
                    <span className="text-on-surface-variant">Time</span>
                    <span className="font-bold text-primary">{booking.startTime} — {booking.endTime}</span>
                  </div>
                  <div className="flex justify-between text-base">
                    <span className="text-on-surface-variant">Starting Tee</span>
                    <span className="font-bold text-primary">{booking.tee}</span>
                  </div>
                  <div className="flex justify-between text-base">
                    <span className="text-on-surface-variant">Players</span>
                    <span className="font-bold text-primary">{booking.players.length} Players</span>
                  </div>
                </div>

                {submitStatus === 'success' && (
                  <div className="flex items-center gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700">
                    <CheckCircle2 className="w-5 h-5 shrink-0 fill-emerald-600 text-white" />
                    <p className="text-sm font-bold">{submitMessage}</p>
                  </div>
                )}
                {submitStatus === 'error' && (
                  <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                    <X className="w-5 h-5 shrink-0" />
                    <p className="text-sm font-bold">{submitMessage}</p>
                  </div>
                )}

                <button
                  onClick={onSubmit}
                  disabled={submitStatus === 'loading' || booking.players.length === 0}
                  className={`w-full py-5 font-headline font-bold text-lg rounded-sm transition-all active:scale-[0.98] duration-200 flex items-center justify-center gap-3 ${
                    submitStatus === 'loading'
                      ? 'bg-primary/60 text-on-primary cursor-not-allowed'
                      : 'bg-primary text-on-primary hover:opacity-90'
                  }`}
                >
                  {submitStatus === 'loading' ? (
                    <>
                      <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                      </svg>
                      Saving to Spreadsheet…
                    </>
                  ) : (
                    'Submit Future Booking Request'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function FutureBookingsScreen({ onBack }: { onBack: () => void; key?: string }) {
  const [bookings, setBookings] = useState<FutureBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingDate, setDeletingDate] = useState<string | null>(null);

  const fetchBookings = () => {
    setLoading(true);
    setError(null);
    fetch('/api/future-bookings')
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          setBookings(data.bookings);
        } else {
          setError(data.error || 'Failed to load bookings');
        }
      })
      .catch(() => setError('Could not connect to the booking server.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchBookings(); }, []);

  const handleDelete = (date: string) => {
    setDeletingDate(date);
    fetch('/api/delete-booking', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date }),
    })
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          fetchBookings();
        } else {
          setError(data.error || 'Failed to delete booking');
        }
      })
      .catch(() => setError('Could not connect to the booking server.'))
      .finally(() => setDeletingDate(null));
  };

  const getPlayers = (b: FutureBooking) =>
    [b.player1, b.player2, b.player3, b.player4].filter(Boolean);

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="pt-24 pb-32 px-6 max-w-3xl mx-auto min-h-screen"
    >
      <Header
        title="Future Bookings"
        leftAction={
          <button onClick={onBack} className="p-2 hover:opacity-80 transition-opacity">
            <ChevronLeft className="w-6 h-6 text-primary" />
          </button>
        }
      />

      <section className="mb-10">
        <h2 className="font-headline text-4xl font-extrabold tracking-tight text-primary mb-2">Pending Bookings</h2>
        <p className="text-on-surface-variant">Upcoming Wednesday slots loaded from Google Sheets.</p>
      </section>

      {loading && (
        <div className="flex flex-col items-center justify-center py-24 gap-4 text-on-surface-variant">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="font-bold">Loading from Google Sheets…</p>
        </div>
      )}

      {!loading && error && (
        <div className="flex items-center gap-4 p-6 bg-red-50 border border-red-200 rounded-xl text-red-700">
          <AlertCircle className="w-6 h-6 shrink-0" />
          <div>
            <p className="font-bold">Could not load bookings</p>
            <p className="text-sm mt-1">{error}</p>
          </div>
        </div>
      )}

      {!loading && !error && bookings.length === 0 && (
        <div className="flex flex-col items-center justify-center py-24 gap-4 text-on-surface-variant">
          <Calendar className="w-12 h-12 text-outline-variant" />
          <p className="font-headline font-bold text-xl text-primary">No pending bookings</p>
          <p className="text-sm">All future Wednesday slots are either booked or not yet scheduled.</p>
        </div>
      )}

      {!loading && !error && bookings.length > 0 && (
        <div className="space-y-4">
          {bookings.map((b, i) => {
            const playerList = getPlayers(b);
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                className="bg-surface-container-lowest rounded-xl p-6 shadow-sm border border-surface-container"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1 min-w-0">
                    <p className="font-headline text-2xl font-extrabold text-primary tracking-tight">{b.date}</p>
                    {(b.fromTime || b.tee) && (
                      <p className="text-sm text-secondary font-bold mt-1">
                        {[b.tee, b.fromTime && b.toTime ? `${b.fromTime} – ${b.toTime}` : b.fromTime].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 ml-3 shrink-0">
                    <span className={`text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full border ${
                      b.status?.toLowerCase().includes('booked')
                        ? 'bg-green-100 text-green-700 border-green-200'
                        : 'bg-amber-100 text-amber-700 border-amber-200'
                    }`}>
                      {b.status || 'Pending'}
                    </span>
                    <button
                      onClick={() => handleDelete(b.date)}
                      disabled={deletingDate === b.date}
                      title="Delete booking"
                      style={{ background: '#fee2e2', border: '1px solid #fecaca', borderRadius: '8px', padding: '6px 8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: deletingDate === b.date ? 0.5 : 1 }}
                    >
                      {deletingDate === b.date
                        ? <Loader2 style={{ width: '15px', height: '15px', color: '#dc2626', animation: 'spin 1s linear infinite' }} />
                        : <Trash2 style={{ width: '15px', height: '15px', color: '#dc2626' }} />
                      }
                    </button>
                  </div>
                </div>

                {b.teeTimeBooked && (
                  <p className="text-sm font-bold text-green-700 mb-3">
                    ✓ Tee time: {b.teeTimeBooked}
                  </p>
                )}

                <div className="border-t border-surface-container pt-4">
                  <p className="text-xs uppercase font-bold tracking-widest text-on-surface-variant mb-3">Players</p>
                  <div className="flex flex-wrap gap-2">
                    {playerList.map((name, j) => (
                      <div key={j} className="flex items-center gap-2 px-3 py-2 bg-surface-container rounded-lg">
                        <div className="w-6 h-6 rounded-full bg-primary-container flex items-center justify-center text-on-primary-container font-bold text-[10px]">
                          {name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                        <span className="text-sm font-bold text-primary">{name}</span>
                      </div>
                    ))}
                    {playerList.length === 0 && (
                      <p className="text-sm text-on-surface-variant italic">No players selected yet</p>
                    )}
                  </div>
                </div>

                {b.notes && (
                  <p className="mt-3 text-sm text-on-surface-variant italic border-t border-surface-container pt-3">
                    {b.notes}
                  </p>
                )}

                {b.triggerDate && (
                  <p className="mt-3 text-xs text-on-surface-variant">
                    Auto-books on <span className="font-bold">{b.triggerDate}</span>
                  </p>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}

function ManagePlayersScreen({
  players,
  selectedPlayers,
  onToggleSelection,
  onBack,
  onAddPlayer,
  onEditPlayer,
  onDeletePlayer,
  onConfirm,
}: {
  players: Player[];
  selectedPlayers: Player[];
  onToggleSelection: (p: Player) => void;
  onBack: () => void;
  onAddPlayer: () => void;
  onEditPlayer: (p: Player) => void;
  onDeletePlayer: (id: string) => void;
  onConfirm: () => void;
  key?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="pt-24 pb-32 px-6 max-w-2xl mx-auto min-h-screen"
    >
      <Header
        title=""
        leftAction={
          <button onClick={onBack} className="p-2 hover:opacity-80 transition-opacity">
            <ChevronLeft className="w-6 h-6 text-primary" />
          </button>
        }
        rightAction={
          <button onClick={onConfirm} className="font-bold text-primary hover:opacity-80 transition-opacity">
            Confirm Selection
          </button>
        }
      />

      <section className="mb-12">
        <h2 className="font-headline text-4xl font-extrabold tracking-tight text-primary mb-2">Manage Players</h2>
        <p className="text-on-surface-variant max-w-md">Save your regular playing partners to quickly add them to your next tee time reservation.</p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          onClick={onAddPlayer}
          className="flex flex-col items-center justify-center p-8 bg-surface-container-low rounded-lg group hover:bg-surface-container-high transition-all duration-300 active:scale-[0.98]"
        >
          <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center mb-4 text-on-primary">
            <UserPlus className="w-6 h-6" />
          </div>
          <span className="font-headline font-bold text-lg text-primary">Add New Player</span>
        </button>

        {players.map((player) => {
          const isSelected = !!selectedPlayers.find(p => p.id === player.id);
          return (
            <div
              key={player.id}
              onClick={() => onToggleSelection(player)}
              className={`p-6 rounded-lg flex flex-col justify-between group cursor-pointer transition-all duration-200 hover:bg-surface-container-high active:bg-surface-container ${
                isSelected ? 'bg-emerald-50 ring-1 ring-emerald-600/20' : 'bg-surface-container-low'
              }`}
            >
              <div className="flex justify-between items-start mb-6">
                <div className="flex flex-col">
                  <span className="font-headline text-xl font-bold text-primary flex items-center gap-2">
                    {isSelected && <CheckCircle2 className="w-5 h-5 text-emerald-600 fill-emerald-600 text-white" />}
                    {player.name}
                  </span>
                  <span className="text-[10px] uppercase tracking-widest text-secondary font-bold mt-1">
                    Mobile: {player.mobile || 'N/A'}
                  </span>
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => { e.stopPropagation(); onEditPlayer(player); }}
                    className="p-2 hover:bg-surface-container rounded-full text-on-surface-variant"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); onDeletePlayer(player.id); }}
                    className="p-2 hover:bg-red-50 hover:text-red-600 rounded-full text-on-surface-variant"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {player.avatar ? (
                  <img src={player.avatar} alt={player.name} className="w-10 h-10 rounded-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-on-primary-container font-headline font-bold text-xs">
                    {player.initials}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="fixed bottom-0 left-0 w-full bg-surface border-t border-surface-container px-6 py-8 z-40">
        <div className="max-w-xl mx-auto">
          <button
            onClick={onConfirm}
            className="w-full bg-primary text-on-primary font-headline font-bold text-lg py-5 rounded-sm tracking-tight hover:opacity-90 active:scale-[0.98] transition-all shadow-xl flex justify-center items-center gap-3"
          >
            <span>Confirm Selection</span>
            <CheckCircle2 className="w-5 h-5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}

function PlayerFormScreen({
  player,
  onBack,
  onSave,
  isEdit,
}: {
  player: Player | null;
  onBack: () => void;
  onSave: (name: string, mobile: string) => void;
  isEdit: boolean;
  key?: string;
}) {
  const [name, setName] = useState(player?.name || '');
  const [mobile, setMobile] = useState(player?.mobile || '');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="min-h-screen flex flex-col"
    >
      <Header
        title={isEdit ? 'Edit Profile' : 'Add New Player'}
        leftAction={
          <button onClick={onBack} className="p-2 hover:opacity-80 transition-opacity">
            <ChevronLeft className="w-6 h-6 text-primary" />
          </button>
        }
      />

      <main className="max-w-xl mx-auto w-full px-6 pt-32 pb-32 flex-grow">
        <div className="flex flex-col items-center mb-16">
          <div className="relative group">
            <div className="w-32 h-40 bg-surface-container-high rounded-xl overflow-hidden flex items-center justify-center relative">
              {player?.avatar ? (
                <img src={player.avatar} alt={player.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <Users className="w-12 h-12 text-outline" />
              )}
            </div>
            <button className="absolute -bottom-2 -right-2 bg-primary text-on-primary p-2 rounded-full shadow-lg hover:opacity-90 active:scale-95 transition-all">
              {isEdit ? <Edit2 className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
            </button>
          </div>
          <p className="mt-4 text-[10px] uppercase font-bold tracking-widest text-on-surface-variant">
            {isEdit ? 'Change Player Photo' : 'Upload Portrait'}
          </p>
        </div>

        <form className="space-y-12" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) { onBack(); return; } onSave(name, mobile); }}>
          <div className="space-y-12">
            <div className="flex flex-col space-y-2 group">
              <label className="text-[10px] uppercase font-bold tracking-widest text-secondary">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="E.g. Alistair Cooke"
                className="bg-transparent border-none border-b border-outline-variant focus:border-primary focus:ring-0 text-lg font-headline font-bold text-primary py-2 transition-all placeholder:text-outline-variant/50 placeholder:font-normal"
              />
            </div>
            <div className="flex flex-col space-y-2 group">
              <label className="text-[10px] uppercase font-bold tracking-widest text-secondary">Mobile Number</label>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+64 21 000 0000"
                className="bg-transparent border-none border-b border-outline-variant focus:border-primary focus:ring-0 text-lg font-headline font-bold text-primary py-2 transition-all placeholder:text-outline-variant/50 placeholder:font-normal"
              />
            </div>
          </div>
        </form>
      </main>

      <div className="fixed bottom-0 left-0 w-full bg-surface border-t border-surface-container px-6 py-8 z-40">
        <div className="max-w-xl mx-auto">
          <button
            onClick={() => { if (!name.trim()) { onBack(); return; } onSave(name, mobile); }}
            className="w-full bg-primary text-on-primary font-headline font-bold text-lg py-5 rounded-sm tracking-tight hover:opacity-90 active:scale-[0.98] transition-all shadow-xl flex justify-center items-center gap-3"
          >
            <span>{isEdit ? 'Update Player Details' : 'Save Player Details'}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
