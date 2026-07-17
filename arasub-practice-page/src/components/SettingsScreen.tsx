import { useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  Globe,
  LogOut,
  Plus,
  Trash2,
  RotateCcw,
  Download,
} from "lucide-react";
import type { LanguagePack, AuthUser, VocabWord } from "../types";

interface SettingsScreenProps {
  msgs: LanguagePack;
  targetLang: string;
  onSetLang: (code: string) => void;
  user: AuthUser | null;
  onLogout: () => void;
  savedVocab: VocabWord[];
  onDeleteWord: (word: string) => void;
  onResetProgress: () => void;
  onBack: () => void;
}

const LANGUAGES = [
  { code: "ar", label: "العربية" },
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "de", label: "Deutsch" },
  { code: "fr", label: "Français" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
  { code: "pt", label: "Português" },
];

export default function SettingsScreen({
  msgs,
  targetLang,
  onSetLang,
  user,
  onLogout,
  savedVocab,
  onDeleteWord,
  onResetProgress,
  onBack,
}: SettingsScreenProps) {
  return (
    <div className="min-h-screen w-full bg-[#0f0f0f] flex flex-col">
      <header className="sticky top-0 z-40 bg-[#0f0f0f]/80 backdrop-blur-xl border-b border-[#1e1e1e] px-4 md:px-8 py-4">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition cursor-pointer group"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span className="text-sm font-bold">{msgs.backToWords}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto p-4 md:p-8 space-y-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-2">
          <h2 className="text-2xl md:text-3xl font-black font-display text-white">{msgs.settings}</h2>
        </motion.div>

        {/* Account */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-[#1a1a2e] border border-[#2a2a4a] rounded-2xl p-6"
        >
          <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4">
            Account
          </h3>
          {user ? (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-white font-bold">{user.email}</p>
                <p className="text-xs text-gray-400 mt-0.5">Logged in</p>
              </div>
              <button
                onClick={onLogout}
                className="flex items-center gap-2 px-4 py-2.5 bg-[#ef5350]/10 border border-[#ef5350]/20 text-[#ef5350] rounded-xl text-xs font-black cursor-pointer hover:bg-[#ef5350]/20 transition uppercase tracking-wider"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          ) : (
            <p className="text-sm text-gray-400">
              Sign in to sync your progress across devices.
            </p>
          )}
        </motion.section>

        {/* Language */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="bg-[#1a1a2e] border border-[#2a2a4a] rounded-2xl p-6"
        >
          <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4 flex items-center gap-2">
            <Globe className="w-4 h-4" />
            {msgs.settings} — {msgs.vocabulary}
          </h3>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                onClick={() => onSetLang(lang.code)}
                className={`py-2 px-1 text-[11px] rounded-lg font-black transition-all border-2 cursor-pointer ${
                  targetLang === lang.code
                    ? "bg-[#0078D7] text-white border-[#0078D7]"
                    : "bg-[#0f0f1f] border-[#2a2a4a] text-gray-400 hover:text-white hover:border-[#0078D7]"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </motion.section>

        {/* Manage vocabulary */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-[#1a1a2e] border border-[#2a2a4a] rounded-2xl p-6"
        >
          <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4">
            {msgs.vocabulary} ({savedVocab.length})
          </h3>
          <div className="flex flex-wrap gap-2 max-h-[200px] overflow-y-auto">
            {savedVocab.map((v) => (
              <div
                key={v.word}
                className="px-3 py-1.5 bg-[#0f0f1f] border border-[#2a2a4a] text-xs text-white rounded-lg flex items-center gap-1.5 font-medium"
              >
                <span>{v.word}</span>
                <button
                  onClick={() => onDeleteWord(v.word)}
                  className="text-gray-500 hover:text-[#ef5350] transition cursor-pointer p-0.5"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
            {savedVocab.length === 0 && (
              <span className="text-xs text-gray-500">{msgs.noWords}</span>
            )}
          </div>
        </motion.section>

        {/* Danger zone */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="bg-[#1a1a2e] border border-[#2a2a4a] rounded-2xl p-6"
        >
          <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4 text-[#ef5350]">
            Danger Zone
          </h3>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={onResetProgress}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#ef5350]/10 border border-[#ef5350]/20 text-[#ef5350] rounded-xl text-xs font-black cursor-pointer hover:bg-[#ef5350]/20 transition uppercase tracking-wider"
            >
              <RotateCcw className="w-4 h-4" />
              Reset All Progress
            </button>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
