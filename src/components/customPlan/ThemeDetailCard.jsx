import React from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Shield, Lamp, Leaf, Compass, Crown, Heart, Cross, Swords, Flag, HandHeart, Users } from 'lucide-react';
import { motion } from 'framer-motion';
import { CURATED_PLANS } from '@/components/bible/plans/curatedPlans';
import { FF_THEME_KEY, FF_PLAN_NAME, HEAR_STEPS, familyFoundationsDays } from '@/components/bible/plans/familyFoundations2027';

const ICON_MAP = {
  cross: Cross,
  shield: Shield,
  lamp: Lamp,
  leaf: Leaf,
  compass: Compass,
  crown: Crown,
  heart: Heart,
  swords: Swords,
  flag: Flag,
  handHeart: HandHeart,
  users: Users,
};

const COLOR_MAP = {
  red: 'bg-red-500/10 text-red-600 dark:text-red-400',
  gold: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  purple: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
  pink: 'bg-pink-500/10 text-pink-600 dark:text-pink-400',
  green: 'bg-green-500/10 text-green-600 dark:text-green-400',
  orange: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
  cyan: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
  rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
};

const THEME_INFO = {
  [FF_THEME_KEY]: {
    name: FF_PLAN_NAME,
    hook: '2027 · A Year to HEAR From God',
    description: 'Read Acts 18 through Revelation 22 together in 2027. Each chapter is read twice, once each day (Monday & Tuesday, Wednesday & Thursday, Friday & Saturday), and Sundays are for rest. Everyone follows the same calendar, so your family can read the same chapter on the same day. Starts Friday, January 1.',
    iconKey: 'users',
    colorKey: 'green',
  },
  WARRIORS_OF_GOD: {
    name: "Warriors of God",
    hook: "Courage that comes from faith.",
    description: "Meet the men and women who fought in faith, from Caleb and Joshua to Deborah, Gideon, Samson, Jonathan, and David's mighty men. Then learn to stand as a soldier of Christ in the armour of God.",
    iconKey: 'swords',
    colorKey: 'red',
    sections: [
      { title: "Called to Courage", count: 4 },
      { title: "Judges & Deliverers", count: 9 },
      { title: "Warriors of the Kingdom", count: 5 },
      { title: "Standing Firm", count: 2 },
      { title: "The Christian Soldier", count: 6 },
    ]
  },
  BATTLE_IS_THE_LORDS: {
    name: "The Battle Is the LORD's",
    hook: "Watch God fight for His people.",
    description: "Walk through Scripture's great victories: the Red Sea, Jericho, Gideon's 300, Goliath, Jehoshaphat's singers, and the fall of Assyria's army. The journey ends with Christ's victory over sin and death.",
    iconKey: 'flag',
    colorKey: 'gold',
    sections: [
      { title: "The LORD Is a Man of War", count: 3 },
      { title: "Conquest", count: 3 },
      { title: "Deliverers & Kings", count: 4 },
      { title: "When God Fought for His People", count: 8 },
      { title: "Victory in Christ", count: 6 },
    ]
  },
  FAMOUS_PRAYERS: {
    name: "Famous Prayers",
    hook: "Learn to pray from the prayers of the Bible.",
    description: "Pray alongside Abraham, Moses, Hannah, David, Solomon, Elijah, Daniel, Jonah, Jesus, and the early church, from Genesis to the last prayer in Revelation.",
    iconKey: 'handHeart',
    colorKey: 'purple',
    sections: [
      { title: "Patriarchs & Moses", count: 6 },
      { title: "Kings & Prophets", count: 10 },
      { title: "Exile & Return", count: 6 },
      { title: "Prayers of the Psalms", count: 5 },
      { title: "Jesus Prays", count: 5 },
      { title: "The Early Church Prays", count: 9 },
    ]
  },
  WHO_IS_JESUS: {
    name: 'Who Is Jesus?',
    hook: 'From prophecy to person, from cross to crown.',
    description: 'This intensive study traces the identity of Jesus Christ from Old Testament prophecy through His earthly ministry, sacrificial death, resurrection, exaltation, and eternal reign. Scripture defines who Jesus is—not opinion, tradition, or culture.',
    iconKey: 'cross',
    colorKey: 'gold',
    sections: [
      { title: 'Promised Messiah (Prophecy)', count: 13 },
      { title: 'Incarnation & Identity', count: 7 },
      { title: 'Ministry & Message', count: 15 },
      { title: 'Rejection, Cross & Atonement', count: 8 },
      { title: 'Resurrection, Exaltation & Eternal Reign', count: 13 },
    ]
  },
  LEADERSHIP_INTENSIVE: {
    name: 'Leadership Intensive',
    hook: 'Lead with wisdom and strength.',
    description: 'A comprehensive study of biblical leadership principles drawn from the lives of Moses, Joshua, David, and other key leaders. Learn what it means to lead God\'s way through both triumph and trial.',
    iconKey: 'shield',
    colorKey: 'blue',
  },
  WISDOM_PLUNGE: {
    name: 'Wisdom Plunge',
    hook: 'Seek wisdom above all else.',
    description: 'Immerse yourself in the wisdom literature of Scripture: Proverbs, Ecclesiastes, Job, and selected Psalms. Gain practical insights for daily living and deep understanding of God\'s ways.',
    iconKey: 'lamp',
    colorKey: 'purple',
  },
  INTENTIONAL_MOTHERHOOD: {
    name: 'The Intentional Mom',
    hook: 'Motherhood shaped by Scripture.',
    description: 'A curated journey through passages that speak to motherhood, family, nurture, and godly character. Build your home on biblical foundations with wisdom from Proverbs, Ruth, and the New Testament.',
    iconKey: 'leaf',
    colorKey: 'pink',
  },
  GODLY_MAN: {
    name: 'The Godly Man',
    hook: 'Strength rooted in character.',
    description: 'Explore what it means to be a man of God through the lives of biblical heroes, the teachings of Christ, and the exhortations of the apostles. Develop integrity, courage, and faithfulness.',
    iconKey: 'shield',
    colorKey: 'green',
  },
  LIVE_WITH_PURPOSE: {
    name: 'Live With Purpose',
    hook: 'Your life has meaning.',
    description: 'Discover God\'s purpose for your life through key passages that reveal His calling, mission, and plan. This reading plan will help you align your days with eternal significance.',
    iconKey: 'compass',
    colorKey: 'orange',
  },
  KNOW_KING_DAVID: {
    name: 'Know King David',
    hook: 'A man after God\'s own heart.',
    description: 'Walk through the life of King David from shepherd boy to anointed king. Experience his victories, failures, worship, and repentance as you learn what it means to pursue God wholeheartedly.',
    iconKey: 'crown',
    colorKey: 'cyan',
  },
  HEART_OF_GOD: {
    name: 'Heart of God',
    hook: 'Know His love. Trust His heart.',
    description: 'Journey through Scripture to understand the character, love, and faithfulness of God. See His heart revealed through His words, His works, and His Son.',
    iconKey: 'heart',
    colorKey: 'rose',
  },
  CHRONOLOGICAL_OT_JOURNEY: {
    name: 'Chronological Old Testament Journey',
    hook: 'Read the OT as one unfolding story in historical order.',
    description: 'Experience the Old Testament in historical order, seeing how God\'s plan unfolds chronologically from creation through the patriarchs, exodus, conquest, kingdom, exile, and return. This journey takes you through the narrative as it happened in time, with Psalms and wisdom literature placed in their historical context.',
    iconKey: 'compass',
    colorKey: 'orange',
  },
  CHRONOLOGICAL_NT_JOURNEY: {
    name: 'Chronological New Testament Journey',
    hook: 'Read the NT as one unfolding story in historical order.',
    description: 'Read the New Testament as one unfolding story—from the birth of Christ to the growth of the Church and the hope of His return. This guided journey follows the historical flow of Acts and places each book in its biblical context.',
    iconKey: 'compass',
    colorKey: 'cyan',
  },
  TWELVE_VOICES_ONE_HOLY_GOD: {
    name: '12 Voices · 1 Holy God',
    hook: 'Hear the Prophets. Know the Holy God.',
    description: 'Journey through all 12 Minor Prophets (Hosea through Malachi) paired with key New Testament passages that reveal how God\'s consistent voice speaks across centuries. Each day explores prophetic themes of judgment, mercy, and redemption—culminating in their fulfillment through Christ and the gospel.',
    iconKey: 'compass',
    colorKey: 'gold',
    sections: [
      { title: 'Hosea: Covenant Love', count: 14 },
      { title: 'Joel: Day of the Lord', count: 3 },
      { title: 'Amos: Justice & Judgment', count: 9 },
      { title: 'Obadiah & Jonah: Mercy to Nations', count: 5 },
      { title: 'Micah: What God Requires', count: 7 },
      { title: 'Nahum, Habakkuk, Zephaniah: Divine Judgment', count: 9 },
      { title: 'Haggai & Zechariah: Rebuild & Restore', count: 16 },
      { title: 'Malachi & NT Fulfillment', count: 21 },
    ]
  },
};

export default function ThemeDetailCard({ open, onClose, themeKey, onConfirm, onStartPlan }) {
  if (!themeKey) return null;
  
  const theme = THEME_INFO[themeKey];
  if (!theme) return null;
  
  const Icon = ICON_MAP[theme.iconKey] || Shield;
  const colorClass = COLOR_MAP[theme.colorKey] || COLOR_MAP.blue;
  
  const isFamilyFoundations = themeKey === FF_THEME_KEY;
  const chapters = isFamilyFoundations
    ? familyFoundationsDays().filter((d) => d.read === 1).map((d) => ({ bookName: d.bookName, chapter: d.chapter }))
    : (CURATED_PLANS[themeKey] || []);
  const totalChapters = chapters.length;
  
  // Chronological journey plans and 12 Voices use 4 chapters/day, others default to 2
  const chaptersPerDay = (themeKey === 'CHRONOLOGICAL_OT_JOURNEY' || themeKey === 'CHRONOLOGICAL_NT_JOURNEY' || themeKey === 'TWELVE_VOICES_ONE_HOLY_GOD') 
    ? 4 
    : 2;
  const recommendedDays = Math.ceil(totalChapters / chaptersPerDay);
  
  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent side="bottom" className="h-[85vh] overflow-y-auto p-0">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
          transition={{ duration: 0.2, ease: 'easeInOut' }}
          className="h-full flex flex-col overflow-y-auto px-6 pt-6"
        >
          <SheetHeader className="px-0">
          <div className="flex items-center gap-3 mb-2">
            <div className={`flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center ${colorClass}`}>
              <Icon className="w-6 h-6" strokeWidth={2.5} />
            </div>
            <div>
              <SheetTitle className="text-2xl">{theme.name}</SheetTitle>
              <SheetDescription className="text-sm italic mt-1">
                {theme.hook}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>
        
        <div className="mt-6 space-y-6 pb-40">
          {/* Description */}
          <div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {theme.description}
            </p>
          </div>
          
          {/* Stats */}
          {isFamilyFoundations ? (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="px-3 py-1.5 rounded-lg bg-muted/50 text-xs font-medium text-muted-foreground">{totalChapters} chapters</div>
            <div className="px-3 py-1.5 rounded-lg bg-muted/50 text-xs font-medium text-muted-foreground">Each read twice</div>
            <div className="px-3 py-1.5 rounded-lg bg-primary/10 text-xs font-semibold text-primary">1 chapter/day · Mon–Sat</div>
            <div className="px-3 py-1.5 rounded-lg bg-primary/10 text-xs font-semibold text-primary">Jan 1 – Dec 31, 2027</div>
          </div>
          ) : (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="px-3 py-1.5 rounded-lg bg-muted/50 text-xs font-medium text-muted-foreground">
              {totalChapters} chapters
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-muted/50 text-xs font-medium text-muted-foreground">
              {(themeKey === 'CHRONOLOGICAL_OT_JOURNEY' || themeKey === 'CHRONOLOGICAL_NT_JOURNEY') ? 'Chronological Study' : (themeKey === 'TWELVE_VOICES_ONE_HOLY_GOD') ? 'Prophetic Study' : 'Thematic Study'}
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-primary/10 text-xs font-semibold text-primary">
              {chaptersPerDay} chapters/day
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-primary/10 text-xs font-semibold text-primary">
              Recommended: ~{recommendedDays} days
            </div>
          </div>
          )}

          {/* H.E.A.R. reading method */}
          {isFamilyFoundations && (
            <div className="mt-4">
              <h3 className="text-sm font-semibold text-foreground mb-3">Read with H.E.A.R.</h3>
              <div className="grid grid-cols-2 gap-2">
                {HEAR_STEPS.map((s) => (
                  <div key={s.letter} className="p-2.5 rounded-lg bg-muted/30">
                    <div className="text-xs font-semibold text-foreground">{s.letter} · {s.word}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{s.line}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {/* Plan Structure (if sections provided) */}
          {theme.sections && (
            <div className="mt-4">
              <h3 className="text-sm font-semibold text-foreground mb-3">Plan Structure</h3>
              <div className="space-y-2">
                {theme.sections.map((section, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2.5 rounded-lg bg-muted/30">
                    <span className="text-xs font-medium text-foreground">{section.title}</span>
                    <span className="text-xs text-muted-foreground">{section.count} chapters</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {/* Preview of books included */}
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-foreground mb-3">Books Included</h3>
            <div className="flex flex-wrap gap-2">
              {Array.from(new Set(chapters.map(ch => ch.bookName))).map((bookName, idx) => (
                <div key={idx} className="px-2.5 py-1 rounded-md bg-muted/30 text-xs font-medium text-foreground">
                  {bookName}
                </div>
              ))}
            </div>
          </div>
          
          {/* CTA */}
          <div className="p-4 bg-background border-t border-border rounded-lg -mx-6">
            <div className="space-y-2">
              <Button 
                onClick={() => {
                  if (onStartPlan) {
                    onStartPlan(themeKey);
                  }
                  onClose();
                }} 
                className="w-full"
              >
                {isFamilyFoundations ? 'Join the 2027 Plan' : 'Start This Plan'}
              </Button>
              {isFamilyFoundations ? (
                <Button variant="outline" onClick={onClose} className="w-full">
                  Cancel
                </Button>
              ) : (
              <div className="flex gap-2">
                <Button variant="outline" onClick={onClose} className="flex-1">
                  Cancel
                </Button>
                <Button 
                  variant="outline"
                  onClick={() => {
                    if (onConfirm) {
                      onConfirm(themeKey);
                    }
                    onClose();
                  }} 
                  className="flex-1"
                >
                  Customize
                </Button>
              </div>
              )}
            </div>
          </div>
        </div>
        </motion.div>
        </SheetContent>
        </Sheet>
        );
        }