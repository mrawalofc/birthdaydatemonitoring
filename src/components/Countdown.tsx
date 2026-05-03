import React, { useState, useEffect, useRef } from 'react';
import { Settings, Check, X, Heart, Star, Sparkles, Clock, Calendar as CalendarIcon, Bell, Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { auth, db, OperationType, handleFirestoreError } from '../lib/firebase';
import { sounds } from '../lib/sounds';
import { collection, doc, setDoc, deleteDoc, onSnapshot, writeBatch, getDocs } from 'firebase/firestore';

interface EventData {
  id: string;
  name: string;
  date: string;
  icon: string;
  isMain?: boolean;
}

const DEFAULT_EVENTS: EventData[] = [
  { id: 'mim', name: "Mim's Birthday", date: '2010-06-15', icon: '🎂', isMain: true },
  { id: 'awal', name: "Awal's Birthday", date: '2000-09-06', icon: '🎉', isMain: true },
  { id: 'anniversary', name: 'Our Anniversary', date: '2025-08-01', icon: '💑', isMain: true }
];

const texts = {
  bn: {
    title: "অমূল্য মুহূর্তগুলা",
    subtitle: "তোমার সাথে কাটানো প্রতিটি ক্ষণ যেন একটি রূপকথা ⏳✨",
    nextAnni: "পরবর্তী মাইলফলক",
    together: "একসাথে কাটানো মহেন্দ্রক্ষণ",
    days: "দিন", hours: "ঘন্টা", minutes: "মিনিট", seconds: "সেকেন্ড",
    age: "বছর",
    quote: '"ভালোবাসা মানে একে অপরের দিকে তাকানো নয়, ভালোবাসা মানে একসাথে একই দিকে তাকানো।"',
    author: "— আন্তোয়ান দে সেন্ত-এক্সুপেরি",
    editDates: "মাইলফলক এডিট করুন",
    save: "পরিবর্তনগুলো সেভ করুন",
    cancel: "বাতিল করুন",
    nameLabel: "নাম",
    dateLabel: "তারিখ",
    addBtn: "নতুন ডেট যোগ করুন",
    deleteBtn: "মুছে ফেলুন",
    iconLabel: "আইকন",
    cloudSync: "ক্লাউড ব্যাকআপ (Google Drive)",
    backupBtn: "ব্যাকআপ তৈরি করুন",
    restoreBtn: "রিস্টোর করুন",
    syncSuccess: "সফলভাবে সিঙ্ক হয়েছে!",
    syncError: "সিঙ্ক করতে সমস্যা হয়েছে",
    restoring: "রিস্টোর হচ্ছে...",
    backingUp: "ব্যাকআপ হচ্ছে...",
    backupsFound: "ব্যাকআপ পাওয়া গেছে",
    noBackups: "কোনো ব্যাকআপ পাওয়া যায়নি"
  },
  en: {
    title: "Precious Moments",
    subtitle: "Every second with you is a story written in stars ⏳✨",
    nextAnni: "Next Milestone",
    together: "Time Spent Together",
    days: "Days", hours: "Hours", minutes: "Minutes", seconds: "Seconds",
    age: "Years",
    quote: '"Love does not consist in gazing at each other, but in looking outward together in the same direction."',
    author: "— Antoine de Saint-Exupéry",
    editDates: "Edit Milestones",
    save: "Save Changes",
    cancel: "Cancel",
    nameLabel: "Name",
    dateLabel: "Date",
    addBtn: "Add New Date",
    deleteBtn: "Delete",
    iconLabel: "Icon",
    cloudSync: "Cloud Backup (Google Drive)",
    backupBtn: "Create Backup",
    restoreBtn: "Restore Data",
    syncSuccess: "Sync Successful!",
    syncError: "Sync Failed",
    restoring: "Restoring...",
    backingUp: "Backing up...",
    backupsFound: "Backups Found",
    noBackups: "No backups found"
  }
};

const EMOJIS = ['🎂', '🎉', '💑', '❤️', '✨', '💍', '🏠', '✈️', '🌟', '🍼', '🎓', '🚀'];

import { GoogleDriveService, DriveBackup } from '../services/googleDriveService';

export const Countdown: React.FC<{ lang: 'bn' | 'en' }> = ({ lang }) => {
  const [events, setEvents] = useState<EventData[]>(() => {
    const saved = localStorage.getItem('love_world_special_dates_v3');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to parse saved dates", e);
      }
    }
    // Migration from v2 (object) to v3 (array)
    const oldSaved = localStorage.getItem('love_world_special_dates_v2');
    if (oldSaved) {
      try {
        const old = JSON.parse(oldSaved);
        return [
          { id: 'mim', ...old.mim, isMain: true },
          { id: 'awal', ...old.awal, isMain: true },
          { id: 'anniversary', ...old.anniversary, isMain: true }
        ];
      } catch (e) {
        console.error("Migration failed", e);
      }
    }
    return DEFAULT_EVENTS;
  });
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState<EventData[]>(events);
  const [timeLeft, setTimeLeft] = useState<{ [key: string]: any }>({});
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(sounds.isEnabled());
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const notifiedToday = useRef<Set<string>>(new Set());

  useEffect(() => {
    sounds.setEnabled(soundEnabled);
  }, [soundEnabled]);

  const playBirthdaySound = () => {
    sounds.play('notification');
  };

  // Use ref for events to avoid dependency loop in timer if needed, 
  // though it's less critical here since events doesn't change often.
  const eventsRef = useRef(events);
  useEffect(() => {
    eventsRef.current = events;
  }, [events]);

  const getNextOccurrence = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    let next = new Date(now.getFullYear(), date.getMonth(), date.getDate());
    if (next < now) next = new Date(now.getFullYear() + 1, date.getMonth(), date.getDate());
    return next;
  };

  const getAge = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    let age = now.getFullYear() - date.getFullYear();
    const hasHad = now.getMonth() > date.getMonth() || (now.getMonth() === date.getMonth() && now.getDate() >= date.getDate());
    if (!hasHad) age--;
    return age;
  };

  const calculateDiff = (target: Date) => {
    const diff = target.getTime() - new Date().getTime();
    if (diff < 0) return { days: 0, hours: 0, minutes: 0, seconds: 0 };
    return {
      days: Math.floor(diff / (1000 * 60 * 60 * 24)),
      hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
      minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
      seconds: Math.floor((diff % (1000 * 60)) / 1000)
    };
  };

  const calculatePast = (dateStr: string) => {
    const start = new Date(dateStr);
    const diff = new Date().getTime() - start.getTime();
    if (diff < 0) return { days: 0, hours: 0, minutes: 0, seconds: 0 };
    return {
      days: Math.floor(diff / (1000 * 60 * 60 * 24)),
      hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
      minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
      seconds: Math.floor((diff % (1000 * 60)) / 1000)
    };
  };

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'granted') {
      setNotificationsEnabled(true);
    }
  }, []);

  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      alert(lang === 'bn' ? 'আপনার ব্রাউজারটি নোটিফিকেশন সাপোর্ট করে না।' : 'Your browser does not support notifications.');
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setNotificationsEnabled(true);
      new Notification(lang === 'bn' ? 'নোটিফিকেশন অন করা হয়েছে! 🎉' : 'Notifications Enabled! 🎉', {
        body: lang === 'bn' ? 'আপনার বিশেষ দিনগুলোতে আমরা আপনাকে জানিয়ে দেব।' : 'We will let you know on your special days.',
        icon: '/favicon.ico'
      });
      playBirthdaySound();
    }
  };

  const checkBirthdays = (eventList: EventData[]) => {
    const now = new Date();
    const todayStr = `${now.getMonth() + 1}-${now.getDate()}`; // M-D format

    eventList.forEach(event => {
      const eventDate = new Date(event.date);
      const eventStr = `${eventDate.getMonth() + 1}-${eventDate.getDate()}`;
      
      const uniqueKey = `${event.id}-${now.getFullYear()}`;

      if (todayStr === eventStr && !notifiedToday.current.has(uniqueKey)) {
        if (notificationsEnabled) {
          new Notification(lang === 'bn' ? `শুভ জন্মদিন / মাইলফলক! 🎉` : `Happy Birthday / Milestone! 🎉`, {
            body: lang === 'bn' ? `আজ ${event.name}! তোমার দিনটি অনেক ভালো কাটুক। ❤️` : `Today is ${event.name}! Have a wonderful day. ❤️`,
            icon: event.icon || '✨'
          });
          playBirthdaySound();
          notifiedToday.current.add(uniqueKey);
        }
      }
    });
  };

  useEffect(() => {
    const timer = setInterval(() => {
      const newTimeLeft: { [key: string]: any } = {};
      events.forEach(event => {
        newTimeLeft[event.id] = calculateDiff(getNextOccurrence(event.date));
      });
      // Special "together" logic still tied to anniversary for now
      const anni = events.find(e => e.id === 'anniversary');
      if (anni) {
        newTimeLeft['together'] = calculatePast(anni.date);
      }
      setTimeLeft(newTimeLeft);

      // Check for birthdays periodically
      if (new Date().getSeconds() === 0) { 
        checkBirthdays(events);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [events, notificationsEnabled]);

  // Firestore Sync Logic
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    const setupSync = async () => {
      const user = auth.currentUser;
      if (!user) return;

      setSyncStatus('syncing');
      const milestoneRef = collection(db, 'users', user.uid, 'milestones');

      // 1. Initial catch-up: Backup local to Firestore if empty
      const snapshot = await getDocs(milestoneRef);
      if (snapshot.empty && events.length > 0) {
        const batch = writeBatch(db);
        events.forEach(e => {
          const docRef = doc(milestoneRef, e.id);
          batch.set(docRef, e);
        });
        await batch.commit();
      }

      // 2. Real-time sub
      unsubscribe = onSnapshot(milestoneRef, (snap) => {
        const firestoreEvents: EventData[] = [];
        snap.forEach(doc => firestoreEvents.push(doc.data() as EventData));
        
        if (firestoreEvents.length > 0) {
          // Merge logic: prefer Firestore but keep structure
          setEvents(firestoreEvents);
        }
        setSyncStatus('synced');
      }, (err) => {
        if (auth.currentUser) handleFirestoreError(err, OperationType.LIST, milestoneRef.path);
        setSyncStatus('error');
      });
    };

    setupSync();
    return () => unsubscribe?.();
  }, [auth.currentUser]);

  const saveToFirestore = async (eventList: EventData[]) => {
    if (!auth.currentUser) return;
    try {
      setSyncStatus('syncing');
      const milestoneRef = collection(db, 'users', auth.currentUser.uid, 'milestones');
      
      const batch = writeBatch(db);
      
      // Get current docs to handle deletes in Firestore
      const snapshot = await getDocs(milestoneRef);
      snapshot.forEach(doc => {
        if (!eventList.find(e => e.id === doc.id)) {
          batch.delete(doc.ref);
        }
      });

      eventList.forEach(e => {
        const docRef = doc(milestoneRef, e.id);
        batch.set(docRef, e);
      });
      await batch.commit();
      setSyncStatus('synced');
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `users/${auth.currentUser?.uid}/milestones`);
      setSyncStatus('error');
    }
  };

  const handleSave = () => {
    setEvents(editFormData);
    localStorage.setItem('love_world_special_dates_v3', JSON.stringify(editFormData));
    saveToFirestore(editFormData);
    sounds.play('success');
    setIsEditing(false);
  };

  const addNewEvent = () => {
    sounds.play('click');
    const newEvent: EventData = {
      id: Math.random().toString(36).substr(2, 9),
      name: 'New Event',
      date: new Date().toISOString().split('T')[0],
      icon: '✨'
    };
    setEditFormData([...editFormData, newEvent]);
  };

  const removeEvent = (id: string) => {
    if (id === 'anniversary' || id === 'mim' || id === 'awal') return; // Protect main ones
    sounds.play('error');
    setEditFormData(editFormData.filter(e => e.id !== id));
  };

  const t = texts[lang];

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: { staggerChildren: 0.15, delayChildren: 0.2 }
    }
  };

  const itemVariants = {
    hidden: { y: 30, opacity: 0 },
    visible: { 
      y: 0, 
      opacity: 1,
      transition: { type: 'spring', damping: 25, stiffness: 120 }
    }
  };

  const anniversaryEvent = events.find(e => e.id === 'anniversary');
  const mainEvents = events.filter(e => e.id !== 'anniversary' && (e.id === 'mim' || e.id === 'awal'));
  const otherEvents = events.filter(e => e.id !== 'anniversary' && e.id !== 'mim' && e.id !== 'awal');

  return (
    <div className="w-full max-w-5xl mx-auto py-16 px-6 relative font-sans text-white">
      {/* Background Atmosphere */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-pink-500/10 blur-[120px] rounded-full animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-purple-500/10 blur-[120px] rounded-full animate-pulse" style={{ animationDelay: '2s' }} />
      </div>

      <div className="relative z-10">
        <div className="flex justify-end mb-12 gap-4">
          {syncStatus !== 'idle' && (
            <div className={`flex items-center gap-2 px-6 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest border backdrop-blur-xl ${
              syncStatus === 'synced' ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400' : 
              syncStatus === 'syncing' ? 'bg-blue-500/20 border-blue-500/30 text-blue-400' : 'bg-rose-500/20 border-rose-500/30 text-rose-400'
            }`}>
              {syncStatus === 'synced' ? <Cloud size={14} /> : syncStatus === 'syncing' ? <RefreshCw size={14} className="animate-spin" /> : <CloudOff size={14} />}
              {syncStatus}
            </div>
          )}
          <motion.button 
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => { sounds.play('click'); setSoundEnabled(!soundEnabled); }}
            className={`p-2.5 rounded-full transition-all border backdrop-blur-xl shadow-lg flex items-center gap-2 ${soundEnabled ? 'bg-pink-500/20 border-pink-500/30 text-pink-300' : 'bg-white/5 border-white/10 text-white/40'}`}
            title={lang === 'bn' ? 'সাউন্ড অন/অফ' : 'Sound On/Off'}
          >
            {soundEnabled ? <Bell size={18} /> : <X size={18} />}
          </motion.button>

          {!notificationsEnabled && (
            <motion.button 
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={requestNotificationPermission}
              className="flex items-center gap-2 px-6 py-2.5 bg-pink-500/20 hover:bg-pink-500/30 text-pink-300 hover:text-white rounded-full transition-all border border-pink-500/30 backdrop-blur-xl shadow-lg group"
            >
              <Bell size={18} className="animate-bounce" />
              <span className="text-xs font-bold uppercase tracking-widest">
                {lang === 'bn' ? 'নোটিফিকেশন অন করুন' : 'Turn On Notifications'}
              </span>
            </motion.button>
          )}

          <motion.button 
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setIsEditing(!isEditing)}
            className="flex items-center gap-2 px-6 py-2.5 bg-white/5 hover:bg-white/10 text-white/80 hover:text-white rounded-full transition-all border border-white/10 backdrop-blur-xl shadow-lg group"
          >
            <Settings size={18} className="group-hover:rotate-90 transition-transform duration-500" />
            <span className="text-xs font-bold uppercase tracking-widest">{t.editDates}</span>
          </motion.button>
        </div>

        <AnimatePresence>
          {isEditing && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-black/40 backdrop-blur-3xl rounded-[2rem] p-8 md:p-12 border border-white/10 shadow-[0_32px_64px_rgba(0,0,0,0.5)] mb-16 relative overflow-hidden group"
            >
              <div className="absolute top-0 right-0 p-8 opacity-10">
                <Settings size={120} className="animate-spin-slow" />
              </div>

              <h3 className="font-serif text-4xl text-white mb-10 text-center tracking-tight">{t.editDates}</h3>
              
              <div className="grid grid-cols-1 gap-8 mb-12 max-h-[60vh] overflow-y-auto pr-4 custom-scrollbar">
                {editFormData.map((item, idx) => (
                  <div key={item.id} className="space-y-6 bg-white/5 p-6 rounded-3xl border border-white/5 relative group/item">
                    {!item.isMain && (
                      <button 
                        onClick={() => removeEvent(item.id)}
                        className="absolute top-4 right-4 p-2 text-white/20 hover:text-red-400 transition-all opacity-0 group-hover/item:opacity-100"
                      >
                        <X size={16} />
                      </button>
                    )}
                    <div className="flex items-center gap-3 mb-2">
                      <span className="text-sm font-black uppercase tracking-[0.2em] text-white/40">
                        {item.id === 'anniversary' ? t.nextAnni : `Milestone #${idx + 1}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-bold text-white/50 uppercase ml-2">{t.nameLabel}</label>
                        <input 
                          type="text" 
                          value={item.name}
                          onChange={e => {
                            const newArr = [...editFormData];
                            newArr[idx].name = e.target.value;
                            setEditFormData(newArr);
                          }}
                          className="bg-black/40 border border-white/10 rounded-xl px-5 py-4 text-white focus:outline-none focus:ring-2 focus:ring-pink-500/30 transition-all font-medium"
                          placeholder="Event Name"
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-bold text-white/50 uppercase ml-2">{t.dateLabel}</label>
                        <input 
                          type="date" 
                          value={item.date}
                          onChange={e => {
                            const newArr = [...editFormData];
                            newArr[idx].date = e.target.value;
                            setEditFormData(newArr);
                          }}
                          className="bg-black/40 border border-white/10 rounded-xl px-5 py-4 text-white focus:outline-none focus:ring-2 focus:ring-pink-500/30 transition-all cursor-pointer font-medium"
                        />
                      </div>
                    </div>
                    <div className="flex flex-col gap-3">
                      <label className="text-[10px] font-bold text-white/50 uppercase ml-2">{t.iconLabel}</label>
                      <div className="flex flex-wrap gap-2">
                        {EMOJIS.map(emoji => (
                          <button
                            key={emoji}
                            onClick={() => {
                              const newArr = [...editFormData];
                              newArr[idx].icon = emoji;
                              setEditFormData(newArr);
                            }}
                            className={`w-10 h-10 flex items-center justify-center rounded-lg transition-all text-xl ${item.icon === emoji ? 'bg-pink-500/40 border-pink-500 border' : 'bg-white/5 hover:bg-white/10'}`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col md:flex-row justify-center gap-6">
                <button 
                  onClick={addNewEvent}
                  className="flex items-center gap-3 px-8 py-4 bg-white/10 text-white rounded-2xl font-black hover:bg-white/20 transition-all border border-white/10"
                >
                  <Clock size={20} />
                  {t.addBtn}
                </button>
                <div className="flex gap-4">
                  <motion.button 
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleSave}
                    className="flex items-center gap-3 px-10 py-5 bg-gradient-to-r from-pink-500 to-rose-500 text-white rounded-2xl font-black shadow-[0_10px_20px_rgba(244,63,94,0.3)] hover:shadow-[0_15px_30px_rgba(244,63,94,0.4)] transition-all flex-1"
                  >
                    <Check size={20} />
                    {t.save}
                  </motion.button>
                  <button 
                    onClick={() => setIsEditing(false)}
                    className="flex items-center gap-3 px-10 py-5 bg-white/10 text-white rounded-2xl font-black hover:bg-white/20 transition-all border border-white/10"
                  >
                    <X size={20} />
                    {t.cancel}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="text-center mb-20"
        >
          <h2 className="font-serif text-6xl md:text-8xl text-white mb-6 drop-shadow-[0_10px_30px_rgba(255,255,255,0.15)] tracking-tighter">
            {t.title}
          </h2>
          <p className="text-white/60 italic text-xl md:text-2xl font-light tracking-wide max-w-2xl mx-auto leading-relaxed">
            {t.subtitle}
          </p>
        </motion.div>

        {/* Main Milestones (Highlights) */}
        <motion.div 
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12"
        >
          {mainEvents.map((item) => (
            <motion.div 
              key={item.id} 
              variants={itemVariants}
              whileHover={{ y: -8 }}
              className="bg-white/5 backdrop-blur-xl rounded-[2.5rem] p-10 border border-white/10 shadow-2xl relative overflow-hidden group"
            >
              <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 bg-white/5 rounded-full blur-2xl group-hover:bg-white/10 transition-colors" />
              
              <div className="flex items-start justify-between mb-8">
                <div>
                  <div className="font-serif text-4xl text-white mb-2 leading-tight">{item.name}</div>
                  <div className="flex items-center gap-2 text-sm text-white/50 font-medium">
                    <CalendarIcon size={14} className="opacity-60" />
                    {new Date(item.date).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                  </div>
                </div>
                <div className="text-5xl drop-shadow-2xl">{item.icon}</div>
              </div>

              <div className="flex items-baseline gap-2 mb-10">
                <span className="text-5xl font-black text-rose-400 drop-shadow-[0_0_15px_rgba(251,113,133,0.3)]">
                  {getAge(item.date)}
                </span>
                <span className="text-sm font-bold uppercase tracking-widest text-white/40">{t.age}</span>
              </div>

              <div className="grid grid-cols-4 gap-3">
                {[
                  { label: t.days, val: timeLeft[item.id]?.days },
                  { label: t.hours, val: timeLeft[item.id]?.hours },
                  { label: t.minutes.slice(0, 3), val: timeLeft[item.id]?.minutes },
                  { label: t.seconds.slice(0, 3), val: timeLeft[item.id]?.seconds },
                ].map((part, j) => (
                  <div key={j} className="bg-black/20 rounded-2xl py-4 border border-white/5 flex flex-col items-center justify-center">
                    <div className="text-xl md:text-2xl font-black text-white">
                      {String(part.val || 0).padStart(2, '0')}
                    </div>
                    <div className="text-[9px] text-white/40 mt-1 uppercase font-black tracking-tighter">{part.label}</div>
                  </div>
                ))}
              </div>
            </motion.div>
          ))}
        </motion.div>

        {/* Global Anniversary Milestone */}
        {anniversaryEvent && (
          <motion.div 
            variants={itemVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            className="bg-white/5 backdrop-blur-xl rounded-[3rem] p-12 border border-white/10 shadow-2xl relative overflow-hidden mb-12 group"
          >
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[80%] h-[80%] bg-purple-500/5 blur-[100px] rounded-full pointer-events-none" />
            
            <div className="text-center relative z-10">
              <div className="inline-flex items-center gap-3 px-5 py-2 bg-purple-500/10 rounded-full border border-purple-500/20 text-purple-300 text-xs font-black uppercase tracking-[0.3em] mb-8">
                <Clock size={14} />
                {t.nextAnni}
              </div>
              
              <div className="text-6xl mb-4 drop-shadow-2xl">{anniversaryEvent.icon}</div>
              <h3 className="font-serif text-5xl md:text-6xl text-white mb-4 tracking-tight drop-shadow-lg">
                {anniversaryEvent.name}
              </h3>
              <div className="text-lg text-white/50 mb-12 font-medium">
                {new Date(anniversaryEvent.date).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
              </div>

              <div className="flex justify-center flex-wrap gap-4 md:gap-8 max-w-3xl mx-auto">
                {[
                  { label: t.days, val: timeLeft[anniversaryEvent.id]?.days },
                  { label: t.hours, val: timeLeft[anniversaryEvent.id]?.hours },
                  { label: t.minutes, val: timeLeft[anniversaryEvent.id]?.minutes },
                  { label: t.seconds, val: timeLeft[anniversaryEvent.id]?.seconds },
                ].map((part, i) => (
                  <div key={i} className="flex flex-col items-center min-w-[80px] md:min-w-[120px]">
                    <div className="relative group/counter">
                      <div className="absolute inset-0 bg-white/5 rounded-3xl blur-xl group-hover/counter:bg-white/10 transition-all" />
                      <div className="relative text-5xl md:text-7xl font-black text-rose-400 drop-shadow-[0_0_20px_rgba(251,113,133,0.4)]">
                        {String(part.val || 0).padStart(2, '0')}
                      </div>
                    </div>
                    <div className="text-[10px] md:text-xs text-white/40 mt-4 uppercase font-black tracking-[0.2em]">{part.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {/* Other Custom Milestones */}
        {otherEvents.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
            {otherEvents.map(item => (
              <motion.div 
                key={item.id}
                variants={itemVariants}
                initial="hidden"
                whileInView="visible"
                className="bg-white/5 backdrop-blur-lg rounded-[2rem] p-6 border border-white/10 text-center"
              >
                <div className="text-4xl mb-3">{item.icon}</div>
                <div className="font-serif text-2xl text-white mb-1">{item.name}</div>
                <div className="text-xs text-white/40 mb-4">{new Date(item.date).toLocaleDateString()}</div>
                <div className="text-2xl font-black text-rose-400 mb-4">{String(timeLeft[item.id]?.days || 0)} <span className="text-[10px] uppercase text-white/30">{t.days}</span></div>
                <div className="flex justify-center gap-2 text-[10px] font-black text-white/60">
                  <span>{String(timeLeft[item.id]?.hours || 0).padStart(2, '0')}H</span>
                  <span>{String(timeLeft[item.id]?.minutes || 0).padStart(2, '0')}M</span>
                  <span>{String(timeLeft[item.id]?.seconds || 0).padStart(2, '0')}S</span>
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {/* Together Timer (Footer Accent) */}
        <motion.div 
          variants={itemVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          className="bg-gradient-to-br from-indigo-950/40 to-purple-950/40 backdrop-blur-2xl rounded-[3rem] p-12 md:p-16 border border-white/10 shadow-3xl text-center"
        >
          <div className="text-yellow-400 mb-8 flex justify-center gap-1">
            {[...Array(5)].map((_, i) => <Star key={i} size={20} fill="currentColor" className="animate-pulse" style={{ animationDelay: `${i * 0.2}s` }} />)}
          </div>
          
          <h3 className="font-serif text-4xl md:text-5xl text-[#fbcfe8] mb-12 tracking-tight">{t.together}</h3>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-10 max-w-4xl mx-auto mb-16">
            {[
              { label: t.days, val: timeLeft.together?.days, color: 'text-rose-400' },
              { label: t.hours, val: timeLeft.together?.hours, color: 'text-amber-400' },
              { label: t.minutes, val: timeLeft.together?.minutes, color: 'text-emerald-400' },
              { label: t.seconds, val: timeLeft.together?.seconds, color: 'text-sky-400' },
            ].map((part, i) => (
              <div key={i} className="bg-white/5 rounded-[2rem] p-6 md:p-8 border border-white/5 flex flex-col items-center">
                <div className={`text-4xl md:text-5xl font-black ${part.color} drop-shadow-lg mb-2`}>
                  {part.val || 0}
                </div>
                <div className="text-[10px] text-white/40 uppercase font-black tracking-widest">{part.label}</div>
              </div>
            ))}
          </div>

          <div className="max-w-2xl mx-auto relative px-12">
            <span className="absolute top-0 left-0 text-7xl text-white/10 font-serif leading-none mt-[-20px]">“</span>
            <p className="font-serif text-2xl md:text-3xl text-white/80 leading-relaxed italic relative z-10">
              {t.quote}
            </p>
            <span className="block mt-8 text-rose-300 font-bold uppercase tracking-[0.2em] text-sm animate-pulse">
              {t.author}
            </span>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

