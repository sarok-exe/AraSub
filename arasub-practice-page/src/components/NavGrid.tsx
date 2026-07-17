import { type ReactNode } from "react";
import { motion } from "motion/react";
import {
  Target,
  BookOpen,
  BarChart3,
  Settings,
} from "lucide-react";
import type { Screen, LanguagePack, AuthUser } from "../types";

interface NavGridProps {
  onNavigate: (screen: Screen) => void;
  onOpenAuth: () => void;
  msgs: LanguagePack;
  user: AuthUser | null;
  xp: number;
  streak: number;
}

interface TileDef {
  id: Screen;
  icon: ReactNode;
  label: string;
  color: string;
  gradient: string;
  shadow: string;
}

const TILES: TileDef[] = [
  {
    id: "practice",
    icon: <Target className="w-12 h-12" />,
    label: "Practice",
    color: "#0078D7",
    gradient: "from-[#0078D7] to-[#005a9e]",
    shadow: "rgba(0,120,215,0.4)",
  },
  {
    id: "vocabulary" as Screen,
    icon: <BookOpen className="w-12 h-12" />,
    label: "Vocabulary",
    color: "#00B7C3",
    gradient: "from-[#00B7C3] to-[#008a94]",
    shadow: "rgba(0,183,195,0.4)",
  },
  {
    id: "progress",
    icon: <BarChart3 className="w-12 h-12" />,
    label: "Progress",
    color: "#FFB900",
    gradient: "from-[#FFB900] to-[#cc9400]",
    shadow: "rgba(255,185,0,0.4)",
  },
  {
    id: "settings",
    icon: <Settings className="w-12 h-12" />,
    label: "Settings",
    color: "#881798",
    gradient: "from-[#881798] to-[#661272]",
    shadow: "rgba(136,23,152,0.4)",
  },
];

export default function NavGrid({ onNavigate, onOpenAuth, msgs, user, xp, streak }: NavGridProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen w-full p-6 md:p-12 relative overflow-hidden">
      {/* Background ambient glow */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#0078D7]/5 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-[#881798]/5 rounded-full blur-3xl" />
      </div>

      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="text-center mb-12 md:mb-16"
      >
        <h1 className="text-5xl md:text-7xl font-black font-display text-white tracking-tight">
          {msgs.appName}
        </h1>
        <p className="text-lg md:text-xl text-gray-400 font-medium mt-2">
          {msgs.tagline}
        </p>
        {user && (
          <div className="flex items-center justify-center gap-4 mt-4 text-sm">
            <span className="text-[#FFB900] font-bold">⭐ {xp} XP</span>
            <span className="text-[#ff6b35] font-bold">🔥 {streak}</span>
            <span className="text-gray-500">|</span>
            <span className="text-gray-400">{user.email}</span>
          </div>
        )}
      </motion.div>

      {/* Windows 8 Start Menu Grid */}
      <div className="grid grid-cols-2 gap-4 md:gap-6 w-full max-w-lg">
        {TILES.map((tile, index) => (
          <motion.button
            key={tile.id}
            initial={{ opacity: 0, y: 40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{
              delay: 0.1 + index * 0.1,
              duration: 0.5,
              ease: [0.16, 1, 0.3, 1],
            }}
            whileHover={{
              y: -8,
              scale: 1.03,
              boxShadow: `0 20px 40px ${tile.shadow}`,
              transition: { duration: 0.2, ease: "easeOut" },
            }}
            whileTap={{ scale: 0.97, y: -2 }}
            onClick={() => {
              if (tile.id === "practice" && !user) {
                onOpenAuth();
              } else {
                onNavigate(tile.id);
              }
            }}
            className="relative aspect-square rounded-3xl flex flex-col items-center justify-center gap-3 text-white font-bold cursor-pointer overflow-hidden group"
            style={{
              background: `linear-gradient(135deg, ${tile.color}, ${tile.color}dd)`,
              boxShadow: `0 8px 32px rgba(0,0,0,0.3)`,
            }}
          >
            {/* Shine overlay */}
            <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent pointer-events-none" />
            
            {/* Hover glow */}
            <div className="absolute inset-0 bg-white/0 group-hover:bg-white/5 transition-all duration-300 pointer-events-none" />

            {/* Icon */}
            <div className="relative z-10 text-white/90 group-hover:text-white transition-colors drop-shadow-lg">
              {tile.icon}
            </div>

            {/* Label */}
            <span className="relative z-10 text-lg md:text-xl font-display font-black tracking-wide drop-shadow-md">
              {tile.label}
            </span>

            {/* Bottom accent line */}
            <div className="absolute bottom-0 left-4 right-4 h-1 bg-white/20 rounded-full" />
          </motion.button>
        ))}
      </div>

      {/* Login hint when not authenticated */}
      {!user && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8, duration: 0.5 }}
          className="mt-8 text-gray-500 text-sm text-center"
        >
          Click <span className="text-[#0078D7] font-bold">Practice</span> to get started
        </motion.p>
      )}
    </div>
  );
}
