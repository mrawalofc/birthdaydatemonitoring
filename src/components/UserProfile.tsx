import React, { useState, useEffect, useRef } from 'react';
import { User, Camera, Edit2, Save, X, Info, Database, Smartphone, Cloud, Download, Upload, RefreshCw, Trash2, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleDriveService, DriveBackup } from '../services/googleDriveService';
import { auth, db } from '../lib/firebase';
import { sounds } from '../lib/sounds';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, getDocs } from 'firebase/firestore';

interface ProfileData {
  name: string;
  bio: string;
  profilePic: string;
}

export const UserProfile: React.FC<{ lang: 'bn' | 'en' }> = ({ lang }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [user, setUser] = useState(auth.currentUser);
  const [driveStatus, setDriveStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [driveError, setDriveError] = useState<string | null>(null);
  const [availableBackups, setAvailableBackups] = useState<DriveBackup[]>([]);
  const [showCloud, setShowCloud] = useState(false);

  const [profile, setProfile] = useState<ProfileData>({
    name: localStorage.getItem('profile_name') || (lang === 'bn' ? 'আমার নাম' : 'My Name'),
    bio: localStorage.getItem('profile_bio') || (lang === 'bn' ? 'আমার সম্পর্কে কিছু কথা...' : 'Something about me...'),
    profilePic: localStorage.getItem('profile_pic') || '',
  });

  const [isEditing, setIsEditing] = useState(false);
  const [tempProfile, setTempProfile] = useState<ProfileData>(profile);

  const t = {
    bn: {
      title: 'ইউজার প্রোফাইল',
      edit: 'এডিট প্রোফাইল',
      save: 'সেভ করুন',
      cancel: 'বাতিল',
      name: 'নাম',
      bio: 'বায়ো',
      pic: 'প্রোফাইল পিকচার',
      upload: 'ছবি আপলোড করুন',
      backupTitle: "ডেটা ও ব্যাকআপ সেন্টার",
      local: "ডিভাইস ব্যাকআপ",
      cloud: "ক্লাউড ব্যাকআপ (Google Drive)",
      download: "ব্যাকআপ ডাউনলোড করুন",
      uploadBtn: "ব্যাকআপ ইম্পোর্ট করুন",
      cloudBackup: "ক্লাউড-এ ব্যাকআপ রাখুন",
      cloudRestore: "ক্লাউড থেকে রিস্টোর",
      lookForBackups: "ব্যাকআপ খুঁজুন",
      backupsFound: "ব্যাকআপ পাওয়া গেছে",
      noBackups: "কোনো ক্লাউড ব্যাকআপ পাওয়া যায়নি",
      security: "*আপনার ডেটা অত্যন্ত গোপনীয় এবং আপনার নিজস্ব ড্রাইভে সংরক্ষিত হয়।",
      backingUp: "ব্যাকআপ হচ্ছে...",
      loadingBackups: "ব্যাকআপ ফাইল খোঁজা হচ্ছে...",
      loginRequired: "ক্লাউড ব্যাকআপের জন্য লগইন করুন"
    },
    en: {
      title: 'User Profile',
      edit: 'Edit Profile',
      save: 'Save Changes',
      cancel: 'Cancel',
      name: 'Name',
      bio: 'Bio',
      pic: 'Profile Picture',
      upload: 'Upload Picture',
      backupTitle: "Data & Backup Center",
      local: "Local Device Backup",
      cloud: "Cloud Backup (Google Drive)",
      download: "Download Backup File",
      uploadBtn: "Import Backup File",
      cloudBackup: "Create Cloud Backup",
      cloudRestore: "Restore from Cloud",
      lookForBackups: "Find Cloud Backups",
      backupsFound: "Cloud Backups Found",
      noBackups: "No cloud backups found",
      security: "*Your data is private and stored only in your own Google Drive.",
      backingUp: "Backing up...",
      loadingBackups: "Searching for backups...",
      loginRequired: "Please login for cloud backup"
    }
  };

  const l = t[lang];

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  useEffect(() => {
    localStorage.setItem('profile_name', profile.name);
    localStorage.setItem('profile_bio', profile.bio);
    localStorage.setItem('profile_pic', profile.profilePic);
  }, [profile]);

  const getAllLocalStorageData = () => {
    const allData: Record<string, string | null> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) allData[key] = localStorage.getItem(key);
    }
    return allData;
  };

  const handleDownloadBackup = () => {
    const allData = getAllLocalStorageData();
    const blob = new Blob([JSON.stringify({ data: allData, timestamp: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `love_world_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    sounds.play('success');
  };

  const handleImportBackup = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!confirm(lang === 'bn' ? "এটি আপনার বর্তমান লোকাল ডেটা ওভাররাইট করবে। আপনি কি নিশ্চিত?" : "This will overwrite your current local data. Are you sure?")) {
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const backup = JSON.parse(e.target?.result as string);
        applyBackup(backup);
      } catch (err) {
        alert(lang === 'bn' ? "ভুল ফাইল ফরমেট!" : "Invalid file format!");
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const applyBackup = (backup: any) => {
    const data = backup.data || backup.localStorage;
    if (data && typeof data === 'object') {
      Object.keys(data).forEach(key => {
        const value = data[key];
        if (value !== null) {
          localStorage.setItem(key, value);
        }
      });
      sounds.play('success');
      setTimeout(() => window.location.reload(), 1000);
    } else {
      throw new Error("Invalid format");
    }
  };

  const handleCloudBackup = async () => {
    if (!user) return;
    try {
      // Ensure we have authorization first while the user gesture is fresh
      await GoogleDriveService.authorize();
      
      setDriveStatus('loading');
      setDriveError(null);
      
      const localStorageData = getAllLocalStorageData();
      const firestoreData: any = {};
      const collections = ['milestones', 'family', 'moments'];
      
      for (const collName of collections) {
        const collRef = collection(db, 'users', user.uid, collName);
        const snap = await getDocs(collRef);
        firestoreData[collName] = snap.docs.map(d => d.data());
      }

      const fullBackup = {
        version: '2.0',
        timestamp: new Date().toISOString(),
        localStorage: localStorageData,
        firestore: firestoreData,
        authorId: user.uid
      };

      await GoogleDriveService.uploadBackup(fullBackup, `love_world_full_backup_${user.uid.slice(0, 5)}_${new Date().toISOString().split('T')[0]}.json`);
      setDriveStatus('success');
      sounds.play('success');
      loadCloudBackups();
      setTimeout(() => setDriveStatus('idle'), 3000);
    } catch (e: any) {
      console.error('Cloud Backup Error:', e);
      setDriveStatus('error');
      if (e.code === 'auth/popup-blocked') {
        setDriveError(lang === 'bn' 
          ? 'পপআপ ব্লক হয়েছে! ব্রাউজার সেটিংসে পপআপ এলাউ করুন (URL বারের ডান দিকে দেখুন)।' 
          : 'Popup blocked! Please allow popups for this site (check the address bar).');
      } else {
        setDriveError(e.message || 'Backup failed');
      }
    }
  };

  const loadCloudBackups = async () => {
    if (!user) return;
    try {
      // Ensure we have authorization first
      await GoogleDriveService.authorize();
      
      setDriveStatus('loading');
      setDriveError(null);
      
      const backups = await GoogleDriveService.listBackups();
      setAvailableBackups(backups);
      setDriveStatus('idle');
      setShowCloud(true);
    } catch (e: any) {
      console.error('List Backups Error:', e);
      setDriveStatus('error');
      if (e.code === 'auth/popup-blocked') {
        setDriveError(lang === 'bn' 
          ? 'পপআপ ব্লক হয়েছে! ব্রাউজার সেটিংসে পপআপ এলাউ করুন।' 
          : 'Popup blocked! Please allow popups for this site.');
      } else {
        setDriveError(e.message || 'Failed to load backups');
      }
    }
  };

  const handleCloudRestore = async (fileId: string) => {
    if (!user || !confirm(lang === 'bn' ? "এটি আপনার বর্তমান ডেটা ওভাররাইট করবে। আপনি কি নিশ্চিত?" : "This will overwrite your current data. Are you sure?")) return;
    
    try {
      // Ensure we have authorization first
      await GoogleDriveService.authorize();
      
      setDriveStatus('loading');
      setDriveError(null);
      
      const backupData = await GoogleDriveService.downloadBackup(fileId);
      applyBackup(backupData);
      setDriveStatus('success');
      sounds.play('success');
      setTimeout(() => window.location.reload(), 2000);
    } catch (e: any) {
      console.error('Cloud Restore Error:', e);
      setDriveStatus('error');
      if (e.code === 'auth/popup-blocked') {
        setDriveError(lang === 'bn' 
          ? 'পপআপ ব্লক হয়েছে! ব্রাউজার সেটিংসে পপআপ এলাউ করুন।' 
          : 'Popup blocked! Please allow popups for this site.');
      } else {
        setDriveError(e.message || 'Restore failed');
      }
    }
  };

  const handleSave = () => {
    setProfile(tempProfile);
    setIsEditing(false);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setTempProfile({ ...tempProfile, profilePic: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto py-12 px-6">
      <motion.div 
        initial={{ opacity: 0, scale: 0.98, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-neutral-900/40 backdrop-blur-3xl rounded-[48px] border border-white/5 p-10 shadow-[0_40px_100px_rgba(0,0,0,0.4)] relative overflow-hidden group"
      >
        {/* Animated background accent */}
        <div className="absolute -top-20 -right-20 w-64 h-64 bg-pink-500/10 blur-[80px] rounded-full group-hover:bg-pink-500/20 transition-colors duration-1000" />
        
        <div className="absolute top-0 right-0 p-10 opacity-[0.03] pointer-events-none group-hover:opacity-[0.05] transition-opacity duration-1000">
          <User size={180} strokeWidth={0.5} />
        </div>

        <div className="flex flex-col md:flex-row items-center gap-10 relative z-10">
          {/* Profile Picture */}
          <div className="relative">
            <motion.div 
              whileHover={{ scale: 1.05 }}
              className="w-40 h-40 rounded-[40px] p-1 bg-gradient-to-br from-pink-500/30 via-white/5 to-blue-500/30 shadow-2xl overflow-hidden"
            >
              <div className="w-full h-full rounded-[38px] overflow-hidden bg-neutral-950 flex items-center justify-center">
                {profile.profilePic ? (
                  <img src={profile.profilePic} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <User size={80} className="text-white/10" />
                )}
              </div>
            </motion.div>
            {!isEditing && (
              <motion.button 
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                onClick={() => setIsEditing(true)}
                className="absolute -bottom-2 -right-2 bg-white text-black p-4 rounded-3xl shadow-2xl hover:scale-110 active:scale-95 transition-all w-12 h-12 flex items-center justify-center"
              >
                <Edit2 size={18} />
              </motion.button>
            )}
          </div>

          <div className="text-center md:text-left space-y-4">
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-[0.4em] font-black text-pink-500/60 mb-2 block">{l.title}</span>
              <h2 className="text-4xl font-black text-white tracking-tight">{profile.name}</h2>
            </div>
            <p className="text-white/40 text-sm font-medium leading-relaxed max-w-sm italic">
              "{profile.bio}"
            </p>
            
            {!isEditing && (
              <div className="pt-4 flex justify-center md:justify-start">
                <button 
                  onClick={() => setIsEditing(true)}
                  className="px-8 py-3 bg-white/5 hover:bg-white/10 text-white rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] transition-all flex items-center gap-3 border border-white/10 backdrop-blur-xl"
                >
                  <Edit2 size={14} className="text-pink-400" />
                  {l.edit}
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.div>

      {/* Backup & Settings Section */}
      <div className="mt-20 space-y-10 relative">
        {/* Decorative background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-[300px] bg-pink-500/5 blur-[120px] rounded-full pointer-events-none" />

        <div className="flex flex-col items-center">
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 px-6 py-2 bg-white/5 rounded-full border border-white/10 mb-4"
          >
            <Database size={14} className="text-pink-400" />
            <span className="text-[10px] uppercase tracking-[0.3em] font-black text-white/60">{l.backupTitle}</span>
          </motion.div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 relative z-10">
          {/* Local Card - The "Foundational" Card */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="md:col-span-7 bg-neutral-900/40 backdrop-blur-3xl rounded-[48px] p-10 border border-white/5 shadow-[0_20px_50px_rgba(0,0,0,0.3)] relative overflow-hidden group hover:border-pink-500/20 transition-all duration-700"
          >
            <div className="absolute top-0 right-0 p-8 text-pink-500/5 group-hover:text-pink-500/10 transition-colors duration-700">
              <Smartphone size={160} strokeWidth={0.5} />
            </div>

            <div className="relative z-10 flex flex-col h-full justify-between">
              <div>
                <h4 className="text-white font-black mb-2 flex items-center gap-3 text-2xl tracking-tight">
                  <span className="w-3 h-3 rounded-full bg-pink-500 shadow-[0_0_15px_rgba(236,72,153,0.5)]" />
                  {l.local}
                </h4>
                <p className="text-white/30 text-xs font-medium mb-10 max-w-[200px] leading-relaxed uppercase tracking-wider">
                  Secure handheld data persistence and manual recovery.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  onClick={handleDownloadBackup}
                  className="bg-white hover:bg-pink-50 text-black py-4 rounded-3xl flex items-center justify-center gap-2 font-black transition-all shadow-[0_10px_30px_rgba(255,255,255,0.1)] active:scale-95 text-xs uppercase tracking-widest"
                >
                  <Download size={16} />
                  {l.download}
                </button>
                
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-white/5 hover:bg-white/10 text-white py-4 rounded-3xl flex items-center justify-center gap-2 font-black transition-all active:scale-95 border border-white/10 text-xs uppercase tracking-widest backdrop-blur-xl"
                >
                  <Upload size={16} />
                  {l.uploadBtn}
                </button>
              </div>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleImportBackup} 
                accept=".json" 
                className="hidden" 
              />
            </div>
          </motion.div>

          {/* Cloud Card - The "Modern" Card */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="md:col-span-5 bg-neutral-900/40 backdrop-blur-3xl rounded-[48px] p-10 border border-white/5 shadow-[0_20px_50px_rgba(0,0,0,0.3)] relative overflow-hidden group hover:border-blue-500/20 transition-all duration-700"
          >
            <div className="absolute top-0 right-0 p-8 text-blue-500/5 group-hover:text-blue-500/10 transition-colors duration-700">
              <Cloud size={140} strokeWidth={0.5} />
            </div>

            <div className="relative z-10 flex flex-col h-full justify-between">
              <div>
                <h4 className="text-white font-black mb-2 flex items-center gap-3 text-2xl tracking-tight">
                  <span className="w-3 h-3 rounded-full bg-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.5)]" />
                  {l.cloud}
                </h4>
                <p className="text-white/30 text-xs font-medium mb-10 leading-relaxed uppercase tracking-wider">
                  Always-on synchronization.
                </p>
              </div>

              {!user ? (
                <div className="bg-white/5 rounded-3xl p-6 border border-white/5 text-center">
                   <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.2em]">{l.loginRequired}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <button
                    onClick={handleCloudBackup}
                    disabled={driveStatus === 'loading'}
                    className="w-full bg-blue-600 hover:bg-blue-500 text-white py-5 rounded-3xl flex items-center justify-center gap-3 font-black transition-all shadow-[0_15px_35px_rgba(37,99,235,0.2)] active:scale-95 text-xs uppercase tracking-widest disabled:opacity-50"
                  >
                    {driveStatus === 'loading' ? <Loader2 size={18} className="animate-spin" /> : <Cloud size={18} />}
                    {driveStatus === 'loading' ? l.backingUp : l.cloudBackup}
                  </button>
                  
                  <button
                    onClick={loadCloudBackups}
                    disabled={driveStatus === 'loading'}
                    className="w-full bg-white/5 hover:bg-white/10 text-white py-5 rounded-3xl flex items-center justify-center gap-3 font-black transition-all active:scale-95 border border-white/10 text-xs uppercase tracking-widest"
                  >
                    {driveStatus === 'loading' ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} />}
                    {l.lookForBackups}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </div>

        {/* Cloud List Results - Overlay style or integrated */}
        {showCloud && availableBackups.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-neutral-900/60 backdrop-blur-3xl rounded-[48px] p-10 border border-white/10 shadow-[0_40px_100px_rgba(0,0,0,0.5)] border-t-white/20"
          >
             <div className="flex items-center justify-between mb-10">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 flex items-center justify-center text-emerald-400">
                    <CheckCircle2 size={24} />
                  </div>
                  <div>
                    <h4 className="text-white font-black text-xl tracking-tight">{l.backupsFound}</h4>
                    <p className="text-[10px] text-white/30 uppercase tracking-[0.2em] font-bold">Encrypted Archive List</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowCloud(false)}
                  className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center text-white/20 hover:text-white hover:bg-white/10 transition-all"
                >
                  <X size={20} />
                </button>
             </div>

             <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[400px] overflow-y-auto pr-4 custom-scrollbar">
                {availableBackups.map(backup => (
                  <div key={backup.id} className="bg-black/20 p-6 rounded-3xl border border-white/5 hover:border-white/20 transition-all group flex items-center justify-between">
                    <div>
                      <p className="text-white font-black text-sm mb-1">{backup.name}</p>
                      <p className="text-[10px] text-white/30 uppercase tracking-widest font-bold">
                        Modified: {new Date(backup.modifiedTime).toLocaleDateString()}
                      </p>
                    </div>
                    <button 
                      onClick={() => handleCloudRestore(backup.id)}
                      className="bg-blue-500/10 hover:bg-blue-500 text-blue-400 hover:text-white px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] transition-all"
                    >
                      Restore
                    </button>
                  </div>
                ))}
             </div>
          </motion.div>
        )}

        {/* Error Message */}
        <AnimatePresence>
          {driveError && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="bg-rose-500/5 border border-rose-500/20 rounded-3xl p-6 flex items-center gap-4 text-rose-300"
            >
              <AlertCircle size={24} className="shrink-0" />
              <p className="text-xs font-bold uppercase tracking-widest">{driveError}</p>
            </motion.div>
          )}
        </AnimatePresence>
        
        <div className="pt-10 border-t border-white/5">
          <p className="max-w-md mx-auto text-[10px] text-white/20 text-center leading-relaxed font-black uppercase tracking-[0.3em]">
            {l.security}
          </p>
        </div>
      </div>

      {/* Edit Modal */}
      <AnimatePresence>
        {isEditing && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsEditing(false)}
              className="absolute inset-0 bg-black/90 backdrop-blur-3xl"
            />
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 30 }}
              className="bg-neutral-900 border border-white/10 w-full max-w-lg rounded-[48px] p-10 relative shadow-[0_50px_150px_rgba(0,0,0,0.8)] overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-pink-500/50 to-transparent" />
              
              {/* Header */}
              <div className="flex items-center justify-between mb-10">
                <div>
                  <h3 className="text-3xl font-black text-white tracking-tight mb-1">{l.edit}</h3>
                  <p className="text-[10px] text-white/30 uppercase tracking-[0.3em] font-bold">Preferences & Identity</p>
                </div>
                <button 
                  onClick={() => setIsEditing(false)}
                  className="w-12 h-12 flex items-center justify-center bg-white/5 hover:bg-white/10 rounded-2xl text-white/40 hover:text-white transition-all"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Form */}
              <div className="space-y-8">
                {/* Pic Upload */}
                <div className="flex flex-col items-center">
                  <div className="relative group">
                    <motion.div 
                      whileHover={{ scale: 1.05 }}
                      className="w-32 h-32 rounded-[32px] p-1 bg-white/10 overflow-hidden shadow-2xl"
                    >
                      <div className="w-full h-full rounded-[28px] overflow-hidden bg-neutral-800 flex items-center justify-center">
                        {tempProfile.profilePic ? (
                          <img src={tempProfile.profilePic} alt="Preview" className="w-full h-full object-cover" />
                        ) : (
                          <User size={48} className="text-white/10" />
                        )}
                      </div>
                    </motion.div>
                    <label className="absolute -bottom-2 -right-2 bg-white text-black p-3 rounded-2xl cursor-pointer hover:scale-110 transition-transform shadow-2xl">
                      <Camera size={18} />
                      <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} />
                    </label>
                  </div>
                  <span className="text-[10px] text-white/30 uppercase tracking-widest font-black mt-4">{l.pic}</span>
                </div>

                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-white/30 uppercase tracking-[0.2em] ml-2">{l.name}</label>
                    <input 
                      type="text" 
                      value={tempProfile.name}
                      onChange={(e) => setTempProfile({...tempProfile, name: e.target.value})}
                      className="w-full bg-black/40 border border-white/5 rounded-3xl px-6 py-4 text-white focus:border-pink-500/50 focus:bg-black/60 outline-none transition-all placeholder:text-white/10 font-bold"
                      placeholder={l.name}
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-white/30 uppercase tracking-[0.2em] ml-2">{l.bio}</label>
                    <textarea 
                      value={tempProfile.bio}
                      onChange={(e) => setTempProfile({...tempProfile, bio: e.target.value})}
                      className="w-full bg-black/40 border border-white/5 rounded-3xl px-6 py-4 text-white focus:border-pink-500/50 focus:bg-black/60 outline-none transition-all h-32 resize-none placeholder:text-white/10 font-bold"
                      placeholder={l.bio}
                    />
                  </div>
                </div>

                <div className="flex gap-4 pt-4">
                  <button 
                    onClick={() => setIsEditing(false)}
                    className="flex-1 py-5 bg-white/5 text-white/60 rounded-3xl font-black text-xs uppercase tracking-widest hover:bg-white/10 transition-all border border-white/5"
                  >
                    {l.cancel}
                  </button>
                  <button 
                    onClick={handleSave}
                    className="flex-[1.5] py-5 bg-white text-black rounded-3xl font-black text-xs uppercase tracking-widest shadow-[0_20px_40px_rgba(255,255,255,0.1)] hover:bg-pink-50 transition-all flex items-center justify-center gap-3"
                  >
                    <Save size={18} />
                    {l.save}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
