import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, Image as ImageIcon, Trash2, FolderPlus, Camera, ChevronLeft, 
  ChevronRight, Upload, Grid, Layout, Edit2, Check, X, Heart, Save,
  MoreHorizontal, FileText, Loader2, Maximize2
} from 'lucide-react';
import Masonry from 'react-masonry-css';
import { sounds } from '../lib/sounds';
import { auth, db, OperationType, handleFirestoreError } from '../lib/firebase';
import { 
  collection, query, onSnapshot, getDocs, setDoc, doc, 
  deleteDoc, updateDoc, serverTimestamp, orderBy 
} from 'firebase/firestore';

interface GalleryItem {
  type: string;
  title: string;
  text: string;
  emoji: string;
}

interface AlbumPhoto {
  url: string;
  caption?: string;
}

interface UploadingFile {
  name: string;
  progress: number;
  status: 'pending' | 'loading' | 'done' | 'error';
}

interface UserAlbum {
  id: string;
  name: string;
  description: string;
  photos: AlbumPhoto[];
  createdAt: string;
}

const galleryData: Record<'bn' | 'en', GalleryItem[]> = {
  bn: [
    { type: "heart", title: "অনন্ত ভালোবাসা", text: "তোমার হৃদয়ে যে জায়গা পেয়েছি, সেটাই আমার সবচেয়ে বড় সম্পদ। চিরকাল তোমার হয়ে থাকতে চাই। তুমি আমার ভালোবাসার শেষ ঠিকানা। 💕", emoji: "💗" },
    { type: "rose", title: "গোলাপের মতো তুমি", text: "গোলাপ ফোটার আগে কাঁটা সহ্য করে। তোমার মতো সুন্দর হতে হলে কিছু কষ্ট সহ্য করতেই হয়। তুমি আমার গোলাপ, তুমি আমার প্রিয়তম। 🌹", emoji: "🌹" },
    { type: "stars", title: "তারার নিচে তুমি", text: "রাতের আকাশের হাজার তারার মধ্যে তুমি আমার সবচেয়ে উজ্জ্বল তারা। তোমার আলোয় আমার জীবন রঙিন হয়ে ওঠে। ✨", emoji: "⭐" },
    { type: "couple", title: "দুজন একসাথে", text: "তোমার হাত ধরলে পৃথিবীর সব সমস্যা ছোট হয়ে যায়। তুমি আমার শক্তি, তুমি আমার ভরসা, তুমি আমার সবকিছু। 🤝💕", emoji: "💑" },
    { type: "moon", title: "চাঁদের কথা", text: "চাঁদ রাতে উঠে তোমাকে দেখতে। কারণ চাঁদও জানে এই পৃথিবীর সবচেয়ে সুন্দর তুমি। তুমি আমার চাঁদ। 🌙", emoji: "🌙" },
    { type: "sunset", title: "সূর্যাস্তের প্রতিজ্ঞা", text: "প্রতি সূর্যাস্তে প্রতিজ্ঞা করি — কাল সকালেও তোমাকে আরও বেশি ভালোবাসবো। এটাই আমার প্রতিদিনের প্রতিজ্ঞা। 🌅", emoji: "🌇" },
    { type: "ocean", title: "সমুদ্রের গভীরতা", text: "সমুদ্রের গভীরতা যতই হোক, আমার ভালোবাসা তার চেয়েও গভীর। তুমি ছাড়া আমার জীবন শূন্য। 🌊", emoji: "🌊" },
    { type: "rain", title: "বৃষ্টির দিনে তুমি", text: "বৃষ্টির শব্দ শুনলে তোমার কথা মনে পড়ে। তোমার সাথে বৃষ্টিতে ভিজতে চাই। তুমি আমার বৃষ্টির দিনের সঙ্গী। 🌧️", emoji: "🌧️" },
    { type: "coffee", title: "সকালের প্রথম চা", text: "তুমি আমার সকালের প্রথম চা — গরম, মিষ্টি, আর আমার দিন শুরুর সেরা অংশ। তুমি ছাড়া সকাল শুরু হয় না। ☕", emoji: "☕" },
    { type: "butterfly", title: "প্রজাপতির মতো তুমি", text: "তোমার কথা ভাবলেই পেটের মধ্যে প্রজাপতি উড়তে শুরু করে। এটাই কি ভালোবাসা? হ্যাঁ, এটাই ভালোবাসা! 🦋", emoji: "🦋" },
    { type: "book", title: "আমার প্রিয় গল্প", text: "আমাদের ভালোবাসার গল্প হাজার বইয়ের চেয়েও সুন্দর। প্রতিটা পাতায় লেখা আছে তোমার নাম। 📖💕", emoji: "📖" },
    { type: "music", title: "তোমার সুরে", text: "তোমার হাসি আমার প্রিয় সঙ্গীত। তোমার কণ্ঠ আমার প্রিয় গান। তুমি আমার সবকিছু। 🎵", emoji: "🎵" },
    { type: "phone", title: "তোমার কলের অপেক্ষায়", text: "তোমার কলের অপেক্ষায় প্রতিটা সেকেন্ড যেন এক যুগ। তোমার কণ্ঠ শুনলে পৃথিবী থেমে যায়। 📱💕", emoji: "📱" },
    { type: "ring", title: "চিরকালের প্রতিজ্ঞা", text: "এই আংটি তোমাকে দেওয়ার স্বপ্ন দেখি। চিরকাল তোমার হাত ধরে হাঁটতে চাই। তুমি আমার চিরকাল। 💍", emoji: "💍" },
    { type: "hug", title: "তোমার আলিঙ্গন", text: "তোমার আলিঙ্গনে পৃথিবীর সব কষ্ট মুছে যায়। তোমার বুকে মাথা রাখলে শান্তি পাই। তুমি আমার আশ্রয়। 🤗", emoji: "🤗" }
  ],
  en: [
    { type: "heart", title: "Infinite Love", text: "The place I have found in your heart is my greatest treasure. I want to be yours forever. You are my love's final destination. 💕", emoji: "💗" },
    { type: "rose", title: "Rose Like You", text: "A rose endures thorns before it blooms. To be as beautiful as you, one must endure some pain. You are my rose, you are my dearest. 🌹", emoji: "🌹" },
    { type: "stars", title: "You Under the Stars", text: "Among thousands of stars in the night sky, you are my brightest star. Your light colors my life. ✨", emoji: "⭐" },
    { type: "couple", title: "Together Forever", text: "When I hold your hand, all the world's problems become small. You are my strength, you are my trust, you are my everything. 🤝💕", emoji: "💑" },
    { type: "moon", title: "Moon's Tale", text: "The moon rises at night to see you. Because even the moon knows you are the most beautiful in this world. You are my moon. 🌙", emoji: "🌙" },
    { type: "sunset", title: "Sunset Promise", text: "With every sunset, I promise — tomorrow morning I will love you even more. This is my daily promise. 🌅", emoji: "🌇" },
    { type: "ocean", title: "Depth of the Ocean", text: "No matter how deep the ocean is, my love is deeper than that. Without you, my life is empty. 🌊", emoji: "🌊" },
    { type: "rain", title: "You in the Rain", text: "The sound of rain reminds me of you. I want to get wet in the rain with you. You are my rainy day companion. 🌧️", emoji: "🌧️" },
    { type: "coffee", title: "Morning Tea", text: "You are my first morning tea — warm, sweet, and the best part of starting my day. Without you, morning doesn't begin. ☕", emoji: "☕" },
    { type: "butterfly", title: "Butterfly Like You", text: "Butterflies start flying in my stomach when I think of you. Is this what love is? Yes, this is love! 🦋", emoji: "🦋" },
    { type: "book", title: "My Favorite Story", text: "Our love story is more beautiful than a thousand books. Every page is written with your name. 📖💕", emoji: "📖" },
    { type: "music", title: "In Your Tune", text: "Your smile is my favorite music. Your voice is my favorite song. You are my everything. 🎵", emoji: "🎵" },
    { type: "phone", title: "Waiting for Your Call", text: "Every second waiting for your call feels like an eternity. When I hear your voice, the world stops. 📱💕", emoji: "📱" },
    { type: "ring", title: "Promise of Forever", text: "I dream of giving you this ring. I want to walk holding your hand forever. You are my forever. 💍", emoji: "💍" },
    { type: "hug", title: "Your Embrace", text: "In your embrace, all the pain of the world disappears. When I rest my head on your chest, I find peace. You are my shelter. 🤗", emoji: "🤗" }
  ]
};

const PhotoItem: React.FC<{
  photo: AlbumPhoto;
  index: number;
  lang: 'bn' | 'en';
  onSelect: () => void;
  onQuickEdit: (caption: string) => void;
  onDelete: (e: React.MouseEvent) => void;
  isQuickEditing: boolean;
  quickEditingCaption: string;
  setQuickEditingCaption: (val: string) => void;
  onSaveQuick: () => void;
  onCancelQuick: () => void;
  viewMode: 'grid' | 'masonry';
  isBulkEditing?: boolean;
  bulkCaption?: string;
  onBulkCaptionChange?: (val: string) => void;
  isSelected?: boolean;
  onToggleSelect?: () => void;
}> = ({
  photo,
  index,
  lang,
  onSelect,
  onQuickEdit,
  onDelete,
  isQuickEditing,
  quickEditingCaption,
  setQuickEditingCaption,
  onSaveQuick,
  onCancelQuick,
  viewMode,
  isBulkEditing,
  bulkCaption,
  onBulkCaptionChange,
  isSelected,
  onToggleSelect
}) => {
  const [isLoaded, setIsLoaded] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.95 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ 
        delay: (index % 10) * 0.05,
        duration: 0.8,
        ease: [0.16, 1, 0.3, 1]
      }}
      whileHover={isBulkEditing ? {} : { y: -12, scale: 1.02, transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] } }}
      className={`rounded-[40px] overflow-hidden relative group shadow-2xl cursor-pointer border-2 border-white/10 bg-white/5 active:scale-[0.96] transition-all duration-700 ${
        viewMode === 'grid' ? 'h-full' : 'h-auto'
      } ${
        isBulkEditing 
          ? isSelected 
            ? 'border-pink-500 ring-4 ring-pink-500/20' 
            : 'border-white/10 ring-0 hover:border-white/40'
          : 'hover:border-white/30'
      }`}
      onClick={isBulkEditing ? onToggleSelect : onSelect}
    >
      <motion.div className={`overflow-hidden relative ${viewMode === 'grid' ? 'h-full' : 'h-auto'} ${isBulkEditing ? 'pb-16' : ''}`}>
        {!isLoaded && (
          <div className="absolute inset-0 bg-white/5 animate-pulse flex items-center justify-center">
            <ImageIcon className="text-white/10" size={24} />
          </div>
        )}
        <motion.img 
          src={photo.url} 
          alt="" 
          onClick={isBulkEditing ? undefined : onSelect}
          loading="lazy"
          onLoad={() => setIsLoaded(true)}
          initial={{ opacity: 0, filter: 'blur(10px)' }}
          animate={{ 
            opacity: isLoaded ? 1 : 0, 
            filter: isLoaded ? 'blur(0px)' : 'blur(10px)' 
          }}
          transition={{ duration: 1, ease: "easeOut" }}
          className={`w-full block transition-transform duration-700 ${viewMode === 'grid' ? 'h-full object-cover' : 'h-auto'} ${isBulkEditing && !isSelected ? 'opacity-40' : 'opacity-100'}`}
          whileHover={isBulkEditing ? {} : { scale: 1.05 }}
        />

        {isBulkEditing && (
          <div className="absolute top-4 left-4 z-20">
            <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all ${isSelected ? 'bg-pink-500 border-pink-500 shadow-lg' : 'bg-black/40 border-white/40 backdrop-blur-md'}`}>
              {isSelected && <Check size={16} className="text-white" />}
            </div>
          </div>
        )}
      </motion.div>
      
      <div className={`absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent transition-opacity duration-500 pointer-events-none ${isBulkEditing ? (isSelected ? 'opacity-40' : 'opacity-60') : 'opacity-0 group-hover:opacity-100'}`} />

      <div className={`absolute bottom-0 left-0 right-0 p-6 transition-all duration-700 z-10 ${isBulkEditing ? 'translate-y-0 opacity-100' : 'translate-y-8 group-hover:translate-y-0 opacity-0 group-hover:opacity-100'}`}>
        {isBulkEditing ? (
          isSelected ? (
            <div className="bg-black/60 backdrop-blur-3xl rounded-3xl p-3 border border-white/10 shadow-2xl ring-1 ring-white/10" onClick={e => e.stopPropagation()}>
              <input
                type="text"
                placeholder="..."
                value={bulkCaption}
                onChange={(e) => onBulkCaptionChange?.(e.target.value)}
                className="w-full bg-white/10 border border-white/10 rounded-2xl px-5 py-3 text-xs text-white outline-none focus:ring-2 focus:ring-pink-500 font-bold transition-all"
              />
            </div>
          ) : (
             <div className="text-center py-2">
               <span className="text-[10px] font-black tracking-widest text-white/40 uppercase">Click to select</span>
             </div>
          )
        ) : isQuickEditing ? (
          <div className="bg-white/10 backdrop-blur-3xl rounded-3xl p-4 flex gap-3 border border-white/30 shadow-2xl ring-1 ring-white/20" onClick={e => e.stopPropagation()}>
            <input
              type="text"
              autoFocus
              value={quickEditingCaption}
              onChange={(e) => setQuickEditingCaption(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSaveQuick();
                if (e.key === 'Escape') onCancelQuick();
              }}
              className="flex-1 bg-white/5 border border-white/20 rounded-2xl px-4 py-3 text-sm text-white outline-none focus:ring-2 focus:ring-pink-500 transition-all"
            />
            <div className="flex gap-2">
              <button 
                onClick={onSaveQuick}
                className="w-11 h-11 rounded-2xl bg-pink-500 text-white flex items-center justify-center hover:bg-pink-600 transition-all shadow-lg active:scale-90"
              >
                <Check size={20} />
              </button>
              <button 
                onClick={onCancelQuick}
                className="w-11 h-11 rounded-2xl bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-all border border-white/10 active:scale-90"
              >
                <X size={20} />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <div 
              className="flex-1 min-w-0 bg-white/10 backdrop-blur-3xl rounded-[24px] px-6 py-4 border border-white/20 shadow-2xl group/caption cursor-text hover:bg-white/20 transition-all ring-1 ring-white/10"
              onClick={(e) => {
                e.stopPropagation();
                onQuickEdit(photo.caption || '');
              }}
            >
              <p className="text-sm text-white font-bold truncate tracking-tight">
                {photo.caption || (lang === 'bn' ? 'ক্যাপশন যোগ করুন...' : 'Add a caption...')}
              </p>
            </div>
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onQuickEdit(photo.caption || '');
              }}
              className="shrink-0 w-14 h-14 rounded-3xl bg-white text-black flex items-center justify-center hover:bg-pink-500 hover:text-white transition-all shadow-2xl transform active:scale-90 hover:rotate-6"
            >
              <Edit2 size={20} />
            </button>
          </div>
        )}
      </div>

      <div className="absolute top-4 right-4 translate-x-4 group-hover:translate-x-0 opacity-0 group-hover:opacity-100 transition-all duration-500 z-10">
        <button 
          onClick={onDelete}
          className="w-10 h-10 rounded-xl bg-red-500/90 text-white flex items-center justify-center hover:bg-red-600 transition-all shadow-xl active:scale-90"
        >
          <Trash2 size={16} />
        </button>
      </div>
    </motion.div>
  );
};

const compressImage = (file: File, maxWidth = 1000, quality = 0.6): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = (height * maxWidth) / width;
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Failed to load image'));
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
  });
};

export const Gallery: React.FC<{ lang: 'bn' | 'en' }> = ({ lang }) => {
  const [activeTab, setActiveTab] = useState<'art' | 'albums'>('art');
  const [selected, setSelected] = useState<GalleryItem | null>(null);
  const [albums, setAlbums] = useState<UserAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAlbum, setSelectedAlbum] = useState<UserAlbum | null>(null);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number | null>(null);
  const [isCreatingAlbum, setIsCreatingAlbum] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [newAlbumDesc, setNewAlbumDesc] = useState('');
  const [editingCaption, setEditingCaption] = useState('');
  const [quickEditingIndex, setQuickEditingIndex] = useState<number | null>(null);
  const [quickEditingCaption, setQuickEditingCaption] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'masonry'>('masonry');
  const [isBulkEditing, setIsBulkEditing] = useState(false);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [bulkCaptions, setBulkCaptions] = useState<Record<number, string>>({});
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [uploadingFiles, setUploadingFiles] = useState<UploadingFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [user, setUser] = useState(auth.currentUser);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((u) => {
      setUser(u);
    });
    return () => unsubscribe();
  }, []);

  const toggleSelect = (index: number) => {
    setSelectedIndices(prev => 
      prev.includes(index) 
        ? prev.filter(i => i !== index) 
        : [...prev, index]
    );
  };

  const toggleSelectAll = () => {
    if (!selectedAlbum) return;
    if (selectedIndices.length === selectedAlbum.photos.length) {
      setSelectedIndices([]);
    } else {
      setSelectedIndices(selectedAlbum.photos.map((_, i) => i));
    }
  };

  const deleteSelectedPhotos = async () => {
    if (!selectedAlbum || !user || selectedIndices.length === 0) return;
    
    const confirmMsg = lang === 'bn' 
      ? `${selectedIndices.length}টি ছবি মুছে ফেলতে চান?` 
      : `Delete ${selectedIndices.length} selected photos?`;
      
    if (confirm(confirmMsg)) {
      sounds.play('error');
      const updatedPhotos = selectedAlbum.photos.filter((_, i) => !selectedIndices.includes(i));
      const albumPath = `users/${user.uid}/albums`;
      
      try {
        await updateDoc(doc(db, albumPath, selectedAlbum.id), {
          photos: updatedPhotos
        });
        setSelectedIndices([]);
        setIsBulkEditing(false);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${albumPath}/${selectedAlbum.id}`);
      }
    }
  };

  useEffect(() => {
    if (!user) {
      setAlbums([]);
      setLoading(false);
      return;
    }

    const albumPath = `users/${user.uid}/albums`;
    const q = query(collection(db, albumPath), orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const albumData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as UserAlbum[];
      setAlbums(albumData);
      setLoading(false);

      if (selectedAlbum) {
        const updatedSelected = albumData.find(a => a.id === selectedAlbum.id);
        if (updatedSelected) {
          setSelectedAlbum(updatedSelected);
        } else {
          setSelectedAlbum(null);
        }
      }
    }, (error) => {
      console.error("Firestore Listen Error:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  const createAlbum = async () => {
    if (!newAlbumName.trim() || !user) return;
    
    const albumId = Date.now().toString();
    const albumPath = `users/${user.uid}/albums`;
    
    sounds.play('success');
    const newAlbum: UserAlbum = {
      id: albumId,
      name: newAlbumName,
      description: newAlbumDesc,
      photos: [],
      createdAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, albumPath, albumId), newAlbum);
      setNewAlbumName('');
      setNewAlbumDesc('');
      setIsCreatingAlbum(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${albumPath}/${albumId}`);
    }
  };

  const deleteAlbum = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    if (confirm(lang === 'bn' ? "আপনি কি নিশ্চিত যে আপনি এই অ্যালবামটি মুছে ফেলতে চান?" : "Are you sure you want to delete this album?")) {
      sounds.play('error');
      const albumPath = `users/${user.uid}/albums`;
      try {
        await deleteDoc(doc(db, albumPath, id));
        if (selectedAlbum?.id === id) setSelectedAlbum(null);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${albumPath}/${id}`);
      }
    }
  };

  const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedAlbum || !user) return;
    const files = Array.from(event.target.files || []) as File[];
    if (files.length > 0) {
      setIsUploading(true);
      setUploadResult(null);
      
      const initialUploads = files.map(f => ({
        name: f.name,
        progress: 0,
        status: 'pending' as const
      }));
      setUploadingFiles(initialUploads);

      const filePromises = files.map((file, index) => {
        // Update progress manually since compressImage doesn't give intermediate progress
        // But it's usually fast enough. We'll set it to 50% when starting and 100% when done.
        setUploadingFiles(prev => {
          const next = [...prev];
          next[index] = { ...next[index], progress: 50, status: 'loading' };
          return next;
        });

        return compressImage(file).then(compressedBase64 => {
          setUploadingFiles(prev => {
            const next = [...prev];
            next[index] = { ...next[index], progress: 100, status: 'done' };
            return next;
          });
          return compressedBase64;
        }).catch(err => {
          setUploadingFiles(prev => {
            const next = [...prev];
            next[index] = { ...next[index], status: 'error' as const };
            return next;
          });
          throw err;
        });
      });

      Promise.all(filePromises).then(async base64Photos => {
        const newPhotos: AlbumPhoto[] = base64Photos.map(url => ({ url, caption: '' }));
        const albumPath = `users/${user.uid}/albums`;
        
        // Approximate size check (Firestore limit is 1MB)
        const currentPhotosSize = JSON.stringify(selectedAlbum.photos).length;
        const newPhotosSize = JSON.stringify(newPhotos).length;
        const totalSize = currentPhotosSize + newPhotosSize;

        if (totalSize > 950000) { // 950KB threshold
          setUploadResult({ 
            type: 'error', 
            message: lang === 'bn' ? 'অ্যালবামের আকারসীমা অতিক্রম করেছে (১ এমবি)। কম ছবি আপলোড করুন।' : 'Album size limit exceeded (1MB). Please upload fewer or smaller photos.' 
          });
          setTimeout(() => setIsUploading(false), 5000);
          return;
        }

        try {
          await updateDoc(doc(db, albumPath, selectedAlbum.id), {
            photos: [...selectedAlbum.photos, ...newPhotos]
          });
          
          sounds.play('success');
          setUploadResult({ 
            type: 'success', 
            message: lang === 'bn' ? `${files.length}টি ছবি সফলভাবে আপলোড করা হয়েছে!` : `Successfully uploaded ${files.length} photos!` 
          });
          setTimeout(() => {
            setIsUploading(false);
            setUploadingFiles([]);
          }, 1500);
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `${albumPath}/${selectedAlbum.id}`);
          throw error;
        }
      }).catch(err => {
        console.error(err);
        setUploadResult({ 
          type: 'error', 
          message: lang === 'bn' ? 'ছবি আপলোড করতে ব্যর্থ হয়েছে।' : 'Failed to upload photos.' 
        });
        setTimeout(() => setIsUploading(false), 3000);
      });
    }
  };

  const deletePhoto = async (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedAlbum || !user) return;
    sounds.play('error');
    const updatedPhotos = [...selectedAlbum.photos];
    updatedPhotos.splice(index, 1);
    
    const albumPath = `users/${user.uid}/albums`;
    try {
      await updateDoc(doc(db, albumPath, selectedAlbum.id), {
        photos: updatedPhotos
      });

      if (selectedPhotoIndex === index) {
        setSelectedPhotoIndex(null);
      } else if (selectedPhotoIndex !== null && selectedPhotoIndex > index) {
        setSelectedPhotoIndex(selectedPhotoIndex - 1);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${albumPath}/${selectedAlbum.id}`);
    }
  };

  const saveCaption = async () => {
    if (!selectedAlbum || selectedPhotoIndex === null || !user) return;
    setSaveStatus('saving');
    sounds.play('success');
    const updatedPhotos = [...selectedAlbum.photos];
    updatedPhotos[selectedPhotoIndex] = { ...updatedPhotos[selectedPhotoIndex], caption: editingCaption };
    
    const albumPath = `users/${user.uid}/albums`;
    try {
      await updateDoc(doc(db, albumPath, selectedAlbum.id), {
        photos: updatedPhotos
      });
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch (error) {
      setSaveStatus('idle');
      handleFirestoreError(error, OperationType.UPDATE, `${albumPath}/${selectedAlbum.id}`);
    }
  };

  const saveQuickCaption = async (index: number) => {
    if (!selectedAlbum || !user) return;
    sounds.play('success');
    const updatedPhotos = [...selectedAlbum.photos];
    updatedPhotos[index] = { ...updatedPhotos[index], caption: quickEditingCaption };
    
    const albumPath = `users/${user.uid}/albums`;
    try {
      await updateDoc(doc(db, albumPath, selectedAlbum.id), {
        photos: updatedPhotos
      });
      setQuickEditingIndex(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${albumPath}/${selectedAlbum.id}`);
    }
  };

  const saveBulkEdit = async () => {
    if (!selectedAlbum || !user) return;
    sounds.play('success');
    const updatedPhotos = selectedAlbum.photos.map((p, idx) => ({
      ...p,
      caption: bulkCaptions[idx] !== undefined ? bulkCaptions[idx] : p.caption
    }));

    const albumPath = `users/${user.uid}/albums`;
    try {
      await updateDoc(doc(db, albumPath, selectedAlbum.id), {
        photos: updatedPhotos
      });
      setIsBulkEditing(false);
      setBulkCaptions({});
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${albumPath}/${selectedAlbum.id}`);
    }
  };

  const navigatePhoto = (direction: 'prev' | 'next') => {
    if (!selectedAlbum || selectedPhotoIndex === null) return;
    
    // Auto-save caption if changed? For now just navigate.
    // Actually, it's better to let user manually save or save on navigation.
    // Let's at least clear/update the input.
    
    let newIndex = selectedPhotoIndex;
    if (direction === 'next') {
      newIndex = (selectedPhotoIndex + 1) % selectedAlbum.photos.length;
    } else {
      newIndex = (selectedPhotoIndex - 1 + selectedAlbum.photos.length) % selectedAlbum.photos.length;
    }
    
    setSelectedPhotoIndex(newIndex);
    setEditingCaption(selectedAlbum.photos[newIndex].caption || '');
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectedPhotoIndex === null) return;
      
      // Don't navigate if user is typing in an input or textarea
      if (
        document.activeElement?.tagName === 'INPUT' || 
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        if (e.key === 'Escape') (document.activeElement as HTMLElement).blur();
        return;
      }

      if (e.key === 'ArrowRight') navigatePhoto('next');
      if (e.key === 'ArrowLeft') navigatePhoto('prev');
      if (e.key === 'Escape') setSelectedPhotoIndex(null);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPhotoIndex, selectedAlbum]);

  const getArtContent = (type: string) => {
    switch(type) {
      case 'heart':
        return <div className="w-24 h-24 bg-gradient-to-br from-pink-400 to-pink-600 rotate-[-45deg] relative animate-pulse shadow-lg before:content-[''] before:absolute before:w-24 before:h-24 before:rounded-full before:bg-pink-400 before:top-[-48px] before:left-0 after:content-[''] after:absolute after:w-24 after:h-24 after:rounded-full after:bg-pink-500 after:top-0 after:left-[48px]" />;
      case 'rose':
        return (
          <div className="relative w-16 h-16 bg-gradient-to-br from-red-500 to-red-700 rounded-full shadow-lg animate-[roseSpin_8s_linear_infinite]">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="absolute w-12 h-12 rounded-full bg-gradient-to-br from-[#e91e63] to-[#ad1457] opacity-80"
                style={{ transform: `rotate(${i * 45}deg) translateX(35px)` }}
              />
            ))}
          </div>
        );
      case 'stars':
        return (
          <div className="grid grid-cols-4 gap-4 w-full h-full p-10">
            {Array.from({ length: 16 }).map((_, i) => (
              <div 
                key={i} 
                className="w-1 h-1 bg-white rounded-full animate-pulse" 
                style={{ animationDelay: `${Math.random() * 2}s` }}
              />
            ))}
            <div className="absolute inset-0 flex items-center justify-center text-5xl">✨</div>
          </div>
        );
      case 'couple': return <div className="text-8xl">💑</div>;
      case 'moon': return <div className="w-24 h-24 rounded-full bg-gradient-to-br from-[#fff9c4] to-[#ffecb3] shadow-2xl animate-pulse" />;
      case 'sunset': return <div className="text-7xl">🌅</div>;
      case 'ocean': return <div className="text-8xl flex flex-col items-center"><span>🌊</span><div className="w-32 h-1 bg-white/20 blur-sm mt-2 animate-pulse" /></div>;
      case 'rain': return <div className="text-7xl">🌧️</div>;
      case 'coffee': return <div className="text-7xl animate-bounce">☕</div>;
      case 'butterfly': return <div className="text-8xl animate-pulse">🦋</div>;
      case 'book': return <div className="text-7xl">📖</div>;
      case 'music': return <div className="text-7xl animate-bounce">🎵</div>;
      case 'phone': return <div className="text-7xl">📱</div>;
      case 'ring': return <div className="text-7xl animate-[heartbeat_1.5s_ease-in-out_infinite]">💍</div>;
      case 'hug': return <div className="text-8xl">🤗</div>;
      default: return <div className="text-5xl">💖</div>;
    }
  };

  const getArtBg = (type: string) => {
    switch(type) {
      case 'rose': return 'bg-gradient-to-b from-[#1a0a2e] to-[#4a1942]';
      case 'stars': return 'bg-gradient-to-b from-[#0d0221] to-[#240b36]';
      case 'moon': return 'bg-gradient-to-b from-[#0f0c29] via-[#302b63] to-[#24243e]';
      case 'sunset': return 'bg-gradient-to-b from-[#ff512f] via-[#dd2476] to-[#8e2de2]';
      case 'ocean': return 'bg-gradient-to-b from-[#006994] to-[#001a2e]';
      case 'rain': return 'bg-gradient-to-b from-[#2c3e50] to-[#34495e]';
      case 'butterfly': return 'bg-gradient-to-br from-[#667eea] to-[#764ba2]';
      case 'music': return 'bg-gradient-to-br from-[#1db954] to-[#191414]';
      case 'ring': return 'bg-gradient-to-br from-[#ffd700] to-[#ff8c00]';
      default: return '';
    }
  };

  const t = {
    bn: {
      art: "রোমান্টিক আর্ট",
      albums: "আমাদের অ্যালবাম",
      addAlbum: "নতুন অ্যালবাম",
      albumPlaceholder: "অ্যালবামের নাম...",
      noAlbums: "এখনো কোনো অ্যালবাম নেই।",
      createBtn: "তৈরি করুন",
      backBtn: "পিছনে",
      uploadBtn: "ছবি যোগ করুন",
      emptyAlbum: "এই অ্যালবামটি খালি।",
      captionPlaceholder: "একটি ক্যাপশন লিখুন...",
      saveCaption: "সংরক্ষণ করুন",
    },
    en: {
      art: "Romantic Art",
      albums: "Our Albums",
      addAlbum: "New Album",
      albumPlaceholder: "Album name...",
      noAlbums: "No albums yet.",
      createBtn: "Create",
      backBtn: "Back",
      uploadBtn: "Add Photo",
      emptyAlbum: "This album is empty.",
      captionPlaceholder: "Write a caption...",
      saveCaption: "Save",
    }
  };

  const l = t[lang];

  return (
    <div className="w-full max-w-6xl mx-auto py-10 px-5 relative">
      {/* Decorative grain overlay */}
      <div className="fixed inset-0 pointer-events-none opacity-[0.03] grayscale contrast-150 z-[1]" style={{ backgroundImage: `url('https://grainy-gradients.vercel.app/noise.svg')` }} />

      {/* Tab Controls */}
      <div className="flex justify-center mb-16 relative z-10">
        <div className="bg-white/5 backdrop-blur-3xl p-2 rounded-[32px] flex border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.3)] ring-1 ring-white/5">
          <button
            onClick={() => { setActiveTab('art'); setSelectedAlbum(null); }}
            className={`flex items-center gap-3 px-10 py-4 rounded-[24px] transition-all font-black text-sm uppercase tracking-wider ${
              activeTab === 'art' ? 'bg-pink-500 text-white shadow-[0_8px_30px_rgba(236,72,153,0.4)]' : 'text-white/40 hover:text-white hover:bg-white/5'
            }`}
          >
            <Layout size={20} />
            {l.art}
          </button>
          <button
            onClick={() => setActiveTab('albums')}
            className={`flex items-center gap-3 px-10 py-4 rounded-[24px] transition-all font-black text-sm uppercase tracking-wider ${
              activeTab === 'albums' ? 'bg-pink-500 text-white shadow-[0_8px_30px_rgba(236,72,153,0.4)]' : 'text-white/40 hover:text-white hover:bg-white/5'
            }`}
          >
            <Grid size={20} />
            {l.albums}
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'art' ? (
          <motion.div
            key="art-grid"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8"
          >
            {galleryData[lang].map((item, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 30, scale: 0.95 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ delay: (i % 6) * 0.1, duration: 0.6, ease: "easeOut" }}
                whileHover={{ 
                  y: -10,
                  transition: { duration: 0.3 }
                }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setSelected(item)}
                className="group relative h-80 rounded-[48px] overflow-hidden border-2 border-white/10 bg-white/5 cursor-pointer shadow-[0_30px_60px_-12px_rgba(0,0,0,0.5)] hover:border-pink-500/50 transition-all duration-700 active:scale-95"
              >
                <div className={`w-full h-full flex items-center justify-center relative ${getArtBg(item.type)}`}>
                  {/* Subtle lighting effect */}
                  <div className="absolute inset-0 bg-gradient-to-tr from-white/10 to-transparent pointer-events-none" />
                  
                  <motion.div
                    whileHover={{ scale: 1.3, rotate: [0, 8, -8, 0] }}
                    transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {getArtContent(item.type)}
                  </motion.div>
                </div>
                
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/40 to-transparent p-10 text-center translate-y-6 group-hover:translate-y-0 opacity-0 group-hover:opacity-100 transition-all duration-700 ease-out">
                  <div className="mb-3 text-pink-400 font-extrabold tracking-tighter text-2xl uppercase">
                    {item.title}
                  </div>
                  <p className="text-xs text-white/50 uppercase tracking-[0.2em] font-black">Tap to interact</p>
                </div>
                
                <div className="absolute top-6 right-6 w-12 h-12 bg-white/5 backdrop-blur-2xl rounded-2xl flex items-center justify-center text-xl opacity-0 group-hover:opacity-100 transition-all duration-500 border border-white/10 shadow-2xl">
                  {item.emoji}
                </div>
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <motion.div
            key="album-view"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
          >
            {!user ? (
              <div className="flex flex-col items-center justify-center py-32 text-center">
                <div className="w-24 h-24 rounded-full bg-white/5 flex items-center justify-center mb-6 border border-white/10 shadow-2xl">
                  <Layout size={40} className="text-white/20" />
                </div>
                <h3 className="text-2xl font-bold text-white mb-2">{lang === 'bn' ? 'লগইন প্রয়োজন' : 'Authentication Required'}</h3>
                <p className="text-white/40 max-w-sm mb-8">
                  {lang === 'bn' ? 'অ্যালবাম তৈরি এবং দেখতে আপনাকে লগইন করতে হবে।' : 'You need to be logged in to create and view your photo albums.'}
                </p>
                <button 
                  onClick={() => {
                    const profileTab = document.querySelector('button[onClick*="profile"]') as HTMLElement;
                    if (profileTab) profileTab.click();
                  }}
                  className="bg-pink-500 hover:bg-pink-600 text-white px-10 py-4 rounded-2xl font-bold shadow-lg transition-all"
                >
                  {lang === 'bn' ? 'প্রোফাইলে যান' : 'Go to Profile'}
                </button>
              </div>
            ) : !selectedAlbum ? (
        loading ? (
          <div className="flex flex-col items-center justify-center py-64">
            <Loader2 size={48} className="text-pink-500 animate-spin mb-4" />
            <p className="text-white/40 font-bold uppercase tracking-widest">{lang === 'bn' ? 'লোড হচ্ছে...' : 'Curating Your Memories...'}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-8">
                <motion.button
                  whileHover={{ scale: 1.05, backgroundColor: 'rgba(255,255,255,0.08)' }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setIsCreatingAlbum(true)}
                  className="aspect-square rounded-[48px] border-4 border-dashed border-white/10 flex flex-col items-center justify-center gap-6 text-white/20 hover:text-pink-400 transition-all bg-white/5 shadow-2xl overflow-hidden group/add"
                >
                  <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center border border-white/10 group-hover/add:scale-110 group-hover/add:bg-pink-500/10 group-hover/add:border-pink-500/20 transition-all">
                    <Plus size={48} className="transition-transform duration-500 group-hover/add:rotate-90" />
                  </div>
                  <span className="font-black text-xs uppercase tracking-[0.3em]">{l.addAlbum}</span>
                </motion.button>

                {albums.map((album, index) => (
                  <motion.div
                    key={album.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: index * 0.05, duration: 0.5 }}
                    whileHover={{ 
                      y: -12,
                      transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] }
                    }}
                    onClick={() => setSelectedAlbum(album)}
                    className={`aspect-square rounded-[56px] bg-white/5 border-2 relative overflow-hidden group cursor-pointer shadow-[0_40px_80px_-15px_rgba(0,0,0,0.6)] transition-all duration-700 ${
                      selectedAlbum?.id === album.id ? 'border-pink-500 ring-8 ring-pink-500/20' : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    {/* Decorative background light */}
                    <div className="absolute -top-1/2 -right-1/2 w-full h-full bg-pink-500/10 blur-[100px] pointer-events-none group-hover:bg-pink-500/20 transition-all duration-700" />
                    
                    {album.photos.length > 0 ? (
                      <div className="w-full h-full relative overflow-hidden bg-black/40">
                        <img 
                          src={album.photos[0].url} 
                          alt="" 
                          loading="lazy"
                          className="w-full h-full object-cover transition-all duration-1000 group-hover:scale-110 group-hover:rotate-1 opacity-80 group-hover:opacity-100" 
                        />
                      </div>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-white/5 to-white/[0.02] relative">
                         <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center border border-white/10 mb-4">
                            <Camera size={32} className="text-white/10 group-hover:text-pink-500/40 transition-colors duration-700 group-hover:scale-110" />
                         </div>
                         <span className="text-[10px] font-black uppercase tracking-widest text-white/20">{l.emptyAlbum}</span>
                      </div>
                    )}

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/40 to-transparent p-8 flex flex-col justify-end translate-y-4 group-hover:translate-y-0 transition-all duration-700">
                      <h4 className="text-white font-black text-2xl mb-1 truncate drop-shadow-2xl tracking-tighter">{album.name}</h4>
                      <div className="flex items-center gap-2">
                         <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-pink-400 bg-pink-500/20 px-3 py-1 rounded-full border border-pink-500/30 backdrop-blur-md">
                           {album.photos.length} Captured
                         </span>
                      </div>
                    </div>

                    <button
                      onClick={(e) => deleteAlbum(album.id, e)}
                      className="absolute top-6 right-6 w-12 h-12 rounded-2xl bg-black/40 backdrop-blur-xl border border-white/10 text-white translate-x-4 opacity-0 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-500 hover:bg-red-500 flex items-center justify-center hover:scale-110 active:scale-90"
                    >
                      <Trash2 size={18} />
                    </button>
                  </motion.div>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-8">
              {/* Horizontal Album Switcher */}
              <div className="flex gap-4 overflow-x-auto pb-4 mb-2 no-scrollbar scroll-smooth relative z-10">
                  {albums.map((album) => (
                    <button
                      key={album.id}
                      onClick={() => {
                        setSelectedAlbum(album);
                        setSelectedPhotoIndex(null);
                      }}
                      className={`shrink-0 flex items-center gap-5 px-8 py-5 rounded-[40px] border-2 transition-all whitespace-nowrap group relative overflow-hidden ${
                        selectedAlbum.id === album.id 
                        ? 'bg-white text-black border-white shadow-[0_20px_50px_rgba(255,255,255,0.2)] scale-110 z-20' 
                        : 'bg-white/5 border-white/10 text-white/40 hover:text-white hover:bg-white/10 hover:border-white/20'
                      }`}
                    >
                      <div className={`w-14 h-14 rounded-3xl overflow-hidden bg-black/20 shrink-0 border-2 transition-all duration-500 ${
                        selectedAlbum.id === album.id ? 'border-pink-500 ring-4 ring-pink-500/20 scale-110' : 'border-white/10 group-hover:scale-105'
                      }`}>
                        {album.photos.length > 0 ? (
                          <img src={album.photos[0].url} alt="" loading="lazy" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-pink-500/20">
                            <Camera size={24} className="text-pink-400" />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col items-start gap-0.5">
                        <span className="font-black text-lg tracking-tight uppercase">{album.name}</span>
                        <span className={`text-[10px] uppercase font-black tracking-widest ${selectedAlbum.id === album.id ? 'text-pink-600' : 'text-white/20'}`}>
                          {album.photos.length} Items
                        </span>
                      </div>
                      {selectedAlbum.id === album.id && (
                        <motion.div 
                          layoutId="active-highlight" 
                          className="absolute inset-0 bg-gradient-to-r from-pink-500/10 to-transparent pointer-events-none" 
                        />
                      )}
                    </button>
                  ))}
                  <button
                    onClick={() => setIsCreatingAlbum(true)}
                    className="shrink-0 flex items-center gap-4 px-8 py-5 rounded-[40px] border-4 border-dashed border-white/10 text-white/20 hover:text-pink-400 hover:border-pink-500/40 hover:bg-pink-500/5 transition-all whitespace-nowrap group/add"
                  >
                    <div className="w-14 h-14 rounded-full bg-white/5 flex items-center justify-center border border-white/10 group-hover/add:scale-110 group-hover:bg-pink-500/10 transition-all">
                      <Plus size={24} />
                    </div>
                    <span className="font-black text-sm uppercase tracking-widest">{l.addAlbum}</span>
                  </button>
                </div>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/5 p-8 rounded-[40px] border border-white/10 backdrop-blur-3xl shadow-2xl relative overflow-hidden group">
                  <div className="absolute inset-0 bg-gradient-to-br from-pink-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none" />
                  <div className="flex items-center gap-5 relative z-10">
                    <button 
                      onClick={() => setSelectedAlbum(null)}
                      className="w-16 h-16 rounded-[24px] bg-white/5 flex items-center justify-center text-white hover:bg-pink-500 hover:shadow-[0_0_50px_rgba(236,72,153,0.4)] transition-all border border-white/10 group/back active:scale-90"
                    >
                      <ChevronLeft size={32} className="group-hover:-translate-x-1 transition-transform" />
                    </button>
                    <div>
                      <h3 className="text-5xl font-black text-white tracking-tighter uppercase">{selectedAlbum.name}</h3>
                      <div className="flex items-center gap-3 mt-1">
                        <div className="flex -space-x-2">
                           <div className="w-2 h-2 rounded-full bg-pink-500 shadow-[0_0_10px_rgba(236,72,153,0.8)]" />
                           <div className="w-2 h-2 rounded-full bg-pink-500/50 animate-ping absolute" />
                        </div>
                        <p className="text-pink-400/60 text-xs font-black uppercase tracking-[0.3em] bg-pink-500/10 px-4 py-1.5 rounded-full border border-pink-500/20 backdrop-blur-xl">{selectedAlbum.photos.length} Captured Moments</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-3 relative z-10">
                    <div className="flex bg-white/5 p-1 rounded-2xl border border-white/10 backdrop-blur-md">
                      {isBulkEditing && (
                        <>
                          <button 
                            onClick={toggleSelectAll}
                            className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${selectedIndices.length === selectedAlbum.photos.length ? 'bg-pink-500 text-white' : 'text-white/40 hover:text-white'}`}
                          >
                            <Check size={16} />
                            <span className="text-xs font-bold uppercase tracking-wider hidden sm:inline">
                              {selectedIndices.length === selectedAlbum.photos.length ? (lang === 'bn' ? 'সব বাদ দিন' : 'Deselect All') : (lang === 'bn' ? 'সব সিলেক্ট' : 'Select All')}
                            </span>
                          </button>
                          {selectedIndices.length > 0 && (
                            <button 
                              onClick={deleteSelectedPhotos}
                              className="flex items-center gap-2 px-4 py-2 rounded-xl transition-all text-red-400 hover:bg-red-500/20"
                            >
                              <Trash2 size={16} />
                              <span className="text-xs font-bold uppercase tracking-wider hidden sm:inline">
                                {lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'} ({selectedIndices.length})
                              </span>
                            </button>
                          )}
                          <div className="w-px h-6 bg-white/10 mx-1 self-center" />
                        </>
                      )}
                      <button 
                        onClick={() => {
                          if (isBulkEditing) {
                            saveBulkEdit();
                            setSelectedIndices([]);
                          } else {
                            setIsBulkEditing(true);
                            setSelectedIndices([]);
                            // Initialize bulk captions
                            const init: Record<number, string> = {};
                            selectedAlbum.photos.forEach((p, i) => init[i] = p.caption || '');
                            setBulkCaptions(init);
                          }
                        }}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${isBulkEditing ? 'bg-green-500 text-white shadow-lg shadow-green-500/20' : 'text-white/40 hover:text-white'}`}
                      >
                        {isBulkEditing ? <Check size={16} /> : <FileText size={16} />}
                        <span className="text-xs font-bold uppercase tracking-wider hidden sm:inline">
                          {isBulkEditing ? (lang === 'bn' ? 'সংরক্ষণ' : 'Save Bulk') : (lang === 'bn' ? 'বাল্ক এডিট' : 'Bulk Edit')}
                        </span>
                      </button>
                      <button 
                        onClick={() => setViewMode('grid')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${viewMode === 'grid' ? 'bg-pink-500 text-white shadow-lg' : 'text-white/40 hover:text-white'}`}
                      >
                        <Grid size={16} />
                        <span className="text-xs font-bold uppercase tracking-wider hidden sm:inline">Grid</span>
                      </button>
                      <button 
                        onClick={() => setViewMode('masonry')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${viewMode === 'masonry' ? 'bg-pink-500 text-white shadow-lg' : 'text-white/40 hover:text-white'}`}
                      >
                        <Layout size={16} />
                        <span className="text-xs font-bold uppercase tracking-wider hidden sm:inline">Masonry</span>
                      </button>
                    </div>

                    <button
                      onClick={() => document.getElementById('photo-upload')?.click()}
                      className="relative group bg-white text-black px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 font-black shadow-xl hover:bg-pink-500 hover:text-white transition-all transform hover:-translate-y-1 active:translate-y-0 text-sm"
                    >
                      <Upload size={16} />
                      {l.uploadBtn}
                    </button>
                  </div>
                  <input id="photo-upload" type="file" multiple accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                </div>

                {selectedAlbum.photos.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-32 text-white border-2 border-dashed border-white/10 rounded-[40px] bg-white/5 space-y-6">
                    <div className="w-24 h-24 rounded-full bg-white/5 flex items-center justify-center border border-white/10 shadow-inner">
                      <ImageIcon size={48} className="text-white/20" />
                    </div>
                    <div className="text-center">
                      <p className="text-2xl font-bold mb-2 tracking-tight">{l.emptyAlbum}</p>
                      <p className="text-white/40 text-sm">{lang === 'bn' ? 'শুরু করতে আপনার প্রথম ছবি আপলোড করুন' : 'Upload your first photo to get started'}</p>
                    </div>
                    <button
                      onClick={() => document.getElementById('photo-upload')?.click()}
                      className="bg-pink-500 hover:bg-pink-600 text-white px-8 py-3.5 rounded-2xl flex items-center justify-center gap-3 font-black shadow-2xl shadow-pink-500/30 transition-all hover:scale-105 active:scale-95 text-sm"
                    >
                      <Plus size={18} />
                      {l.uploadBtn}
                    </button>
                  </div>
                ) : (
                  viewMode === 'masonry' ? (
                    <Masonry
                      breakpointCols={{
                        default: 4,
                        1100: 3,
                        700: 2,
                        500: 1
                      }}
                      className="flex -ml-4 w-auto"
                      columnClassName="pl-4 bg-clip-padding"
                    >
                      {selectedAlbum.photos.map((photo, i) => (
                        <div key={i} className="mb-6">
                          <PhotoItem 
                            photo={photo} 
                            index={i} 
                            lang={lang}
                            onSelect={() => {
                              setSelectedPhotoIndex(i);
                              setEditingCaption(photo.caption || '');
                            }}
                            onQuickEdit={(caption) => {
                              setQuickEditingIndex(i);
                              setQuickEditingCaption(caption);
                            }}
                            onDelete={(e) => deletePhoto(i, e)}
                            isQuickEditing={quickEditingIndex === i}
                            quickEditingCaption={quickEditingCaption}
                            setQuickEditingCaption={setQuickEditingCaption}
                            onSaveQuick={() => saveQuickCaption(i)}
                            onCancelQuick={() => setQuickEditingIndex(null)}
                            viewMode={viewMode}
                            isBulkEditing={isBulkEditing}
                            bulkCaption={bulkCaptions[i]}
                            onBulkCaptionChange={(val) => setBulkCaptions(prev => ({...prev, [i]: val}))}
                            isSelected={selectedIndices.includes(i)}
                            onToggleSelect={() => toggleSelect(i)}
                          />
                        </div>
                      ))}
                    </Masonry>
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                      {selectedAlbum.photos.map((photo, i) => (
                        <div key={i} className="aspect-square">
                          <PhotoItem 
                            photo={photo} 
                            index={i} 
                            lang={lang}
                            onSelect={() => {
                              setSelectedPhotoIndex(i);
                              setEditingCaption(photo.caption || '');
                            }}
                            onQuickEdit={(caption) => {
                              setQuickEditingIndex(i);
                              setQuickEditingCaption(caption);
                            }}
                            onDelete={(e) => deletePhoto(i, e)}
                            isQuickEditing={quickEditingIndex === i}
                            quickEditingCaption={quickEditingCaption}
                            setQuickEditingCaption={setQuickEditingCaption}
                            onSaveQuick={() => saveQuickCaption(i)}
                            onCancelQuick={() => setQuickEditingIndex(null)}
                            viewMode={viewMode}
                            isBulkEditing={isBulkEditing}
                            bulkCaption={bulkCaptions[i]}
                            onBulkCaptionChange={(val) => setBulkCaptions(prev => ({...prev, [i]: val}))}
                            isSelected={selectedIndices.includes(i)}
                            onToggleSelect={() => toggleSelect(i)}
                          />
                        </div>
                      ))}
                    </div>
                  )
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Popups */}
      <AnimatePresence>
        {isUploading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-[1100] p-5"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-[#1a0a2e] border border-white/20 p-6 rounded-[32px] w-full max-w-md shadow-[0_0_50px_rgba(236,72,153,0.2)]"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-black text-white flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-pink-500/20 flex items-center justify-center">
                    <Upload className="text-pink-500" size={16} />
                  </div>
                  {lang === 'bn' ? 'ছবি আপলোড হচ্ছে...' : 'Uploading Photos...'}
                </h3>
                {uploadResult && (
                  <motion.div 
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider ${
                      uploadResult.type === 'success' ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
                    }`}
                  >
                    {uploadResult.type === 'success' ? <Check size={14} /> : <X size={14} />}
                    {uploadResult.message}
                  </motion.div>
                )}
              </div>

              <div className="max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar space-y-4">
                {uploadingFiles.map((file, idx) => (
                  <div key={idx} className="bg-white/5 rounded-2xl p-4 border border-white/5">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center shrink-0">
                          <ImageIcon size={14} className="text-white/40" />
                        </div>
                        <span className="text-sm font-medium text-white truncate">{file.name}</span>
                      </div>
                      <span className={`text-xs font-bold ${file.status === 'error' ? 'text-red-400' : 'text-pink-400'}`}>
                        {file.status === 'error' ? (lang === 'bn' ? 'ব্যর্থ' : 'Error') : `${file.progress}%`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${file.progress}%` }}
                        className={`h-full transition-all duration-300 ${
                          file.status === 'error' ? 'bg-red-500' : 'bg-gradient-to-r from-pink-500 to-purple-500'
                        }`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}

        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/90 backdrop-blur-[24px] flex items-center justify-center z-[1000] p-8"
            onClick={() => setSelected(null)}
          >
            <motion.div
              initial={{ scale: 0.8, y: 100, rotateX: 20 }}
              animate={{ scale: 1, y: 0, rotateX: 0 }}
              exit={{ scale: 0.8, y: 100, rotateX: 20 }}
              style={{ perspective: 2000 }}
              className="bg-zinc-950 rounded-[48px] overflow-hidden max-w-2xl w-full border-2 border-white/10 shadow-[0_50px_100px_-20px_rgba(0,0,0,1)] relative group/modal"
              onClick={e => e.stopPropagation()}
            >
              <div className={`h-[400px] relative flex items-center justify-center overflow-hidden ${getArtBg(selected.type)}`}>
                <div className="absolute inset-0 bg-gradient-to-tr from-white/10 to-transparent pointer-events-none" />
                <motion.div
                   animate={{ 
                     scale: [1, 1.1, 1],
                     rotate: [0, 5, -5, 0]
                   }}
                   transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
                >
                  {getArtContent(selected.type)}
                </motion.div>
                
                <button 
                  onClick={() => setSelected(null)}
                  className="absolute top-8 right-8 w-14 h-14 rounded-full bg-black/40 backdrop-blur-3xl border border-white/10 text-white flex items-center justify-center hover:bg-pink-500 hover:border-pink-500 transition-all active:scale-90 group/close"
                >
                  <X size={24} className="group-hover/close:rotate-90 transition-transform duration-300" />
                </button>
              </div>

              <div className="p-12 text-center bg-zinc-950 relative">
                {/* Decorative dots */}
                <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
                
                <h3 className="text-[10px] uppercase font-black tracking-[0.5em] text-pink-500 mb-6 drop-shadow-[0_0_10px_rgba(236,72,153,0.5)]">
                  {selected.emoji} {selected.title}
                </h3>
                <p className="text-2xl md:text-3xl text-white/90 leading-snug font-bold tracking-tight mb-8 px-4">
                  “{selected.text}”
                </p>
                
                <div className="flex items-center justify-center gap-4 mb-2">
                   <div className="w-12 h-px bg-white/5" />
                   <div className="text-xl animate-pulse flex gap-2">
                     <Heart size={20} className="fill-pink-500 text-pink-500" />
                     <Heart size={20} className="fill-pink-500 text-pink-500 opacity-50" />
                     <Heart size={20} className="fill-pink-500 text-pink-500 opacity-20" />
                   </div>
                   <div className="w-12 h-px bg-white/5" />
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}

        {isCreatingAlbum && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-[1000] p-5"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-[#1a0a2e] border border-white/20 p-8 rounded-[30px] w-full max-w-md shadow-2xl"
            >
              <h3 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
                <FolderPlus className="text-pink-400" />
                {l.addAlbum}
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-black text-white/30 uppercase tracking-[0.2em] mb-2 ml-1">Album Title</label>
                  <input
                    type="text"
                    autoFocus
                    placeholder={l.albumPlaceholder}
                    value={newAlbumName}
                    onChange={(e) => setNewAlbumName(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-white focus:ring-2 focus:ring-pink-500/50 outline-none transition-all placeholder:text-white/20 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-white/30 uppercase tracking-[0.2em] mb-2 ml-1">Short Description</label>
                  <textarea
                    placeholder={lang === 'bn' ? 'অ্যালবামের বর্ণনা...' : 'Capturing our special days...'}
                    value={newAlbumDesc}
                    onChange={(e) => setNewAlbumDesc(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-white focus:ring-2 focus:ring-pink-500/50 outline-none transition-all h-24 resize-none placeholder:text-white/20 font-bold"
                  />
                </div>
              </div>
              <div className="flex gap-4 mt-8">
                <button
                  onClick={() => setIsCreatingAlbum(false)}
                  className="flex-1 py-3 text-white/60 font-bold hover:text-white transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={createAlbum}
                  className="flex-1 bg-pink-500 hover:bg-pink-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-pink-500/20 transition-all"
                >
                  {l.createBtn}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
        {selectedPhotoIndex !== null && selectedAlbum && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/95 backdrop-blur-2xl flex items-center justify-center z-[1001] p-0 md:p-10"
            onClick={() => setSelectedPhotoIndex(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-full h-full flex flex-col items-center justify-center relative p-5 gap-6"
              onClick={e => e.stopPropagation()}
            >
              {/* Close Button */}
              <button 
                onClick={() => setSelectedPhotoIndex(null)}
                className="absolute top-6 right-6 w-12 h-12 bg-white/10 rounded-full flex items-center justify-center text-white hover:bg-white/20 z-50 transition-all active:scale-90"
              >
                <Plus size={24} className="rotate-45" />
              </button>

              {/* Main Viewer Area */}
              <div className="relative w-full flex-1 flex items-center justify-center group">
                {/* Previous Button */}
                <button 
                  onClick={() => navigatePhoto('prev')}
                  className="absolute left-4 md:left-10 w-14 h-14 bg-white/10 hover:bg-pink-500 rounded-full flex items-center justify-center text-white transition-all z-20 shadow-2xl backdrop-blur-md opacity-40 hover:opacity-100 group-hover:opacity-70 transition-opacity"
                >
                  <ChevronLeft size={32} />
                </button>

                <div className="relative max-w-full max-h-[75vh] flex items-center justify-center rounded-[40px] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.5)] border border-white/10">
                  <motion.img 
                    key={selectedPhotoIndex}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    src={selectedAlbum.photos[selectedPhotoIndex]?.url} 
                    alt="" 
                    className="max-w-full max-h-[75vh] object-contain"
                  />
                </div>

                {/* Next Button */}
                <button 
                  onClick={() => navigatePhoto('next')}
                  className="absolute right-4 md:right-10 w-14 h-14 bg-white/10 hover:bg-pink-500 rounded-full flex items-center justify-center text-white transition-all z-20 shadow-2xl backdrop-blur-md opacity-40 hover:opacity-100 group-hover:opacity-70 transition-opacity"
                >
                  <ChevronRight size={32} />
                </button>
              </div>

              {/* Caption & Controls */}
              <div className="w-full max-w-2xl bg-white/5 backdrop-blur-3xl rounded-[35px] p-6 border border-white/10 shadow-2xl mb-4">
                <div className="flex flex-col md:flex-row gap-4 items-center">
                  <div className="flex-1 w-full text-center md:text-left">
                    <p className="text-white/40 text-[10px] uppercase tracking-widest font-bold mb-2">Photo {selectedPhotoIndex + 1} of {selectedAlbum.photos.length}</p>
                    <input
                      type="text"
                      value={editingCaption}
                      onChange={(e) => setEditingCaption(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveCaption();
                        if (e.key === 'Escape') setSelectedPhotoIndex(null);
                      }}
                      placeholder={l.captionPlaceholder}
                      className="w-full bg-black/40 border-b-2 border-white/10 focus:border-pink-500 px-4 py-3 text-white outline-none transition-all placeholder:italic rounded-t-xl font-bold"
                    />
                  </div>
                  <button
                    onClick={saveCaption}
                    disabled={saveStatus === 'saving'}
                    className={`w-full md:w-auto px-10 py-4 rounded-2xl font-bold flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 ${
                      saveStatus === 'saved' 
                        ? 'bg-green-500 text-white shadow-green-500/20' 
                        : 'bg-pink-500 hover:bg-pink-600 text-white shadow-pink-500/20'
                    }`}
                  >
                    {saveStatus === 'saved' ? (
                      <>
                        <Check size={18} />
                        {lang === 'bn' ? 'সংরক্ষিত' : 'Saved'}
                      </>
                    ) : (
                      <>
                        <Save size={18} />
                        {l.saveCaption}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

