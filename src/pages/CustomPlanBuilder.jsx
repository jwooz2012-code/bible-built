import React, { useState, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/AuthContext';
import { createPageUrl } from '@/utils';
import { getDateKey, addDaysKey, formatDateLong } from '@/components/bible/utils/dateUtils';
import { generatePlanSchedule } from '@/components/bible/plans/planGenerator';
import { BIBLE_BOOKS } from '@/components/bible/bibleData';
import { CURATED_PLANS } from '@/components/bible/plans/curatedPlans';
import { flattenCharacterSections } from '@/components/bible/plans/characterLibrary';
import { PLAN_PRESETS } from '@/components/bible/plans/planPresets';
import { FF_THEME_KEY, FF_PLAN_NAME, isFamilyFoundationsPlan } from '@/components/bible/plans/familyFoundations2027';
import { savePlan } from '@/components/bible/plans/savePlan';
import { startFamilyFoundationsPlan } from '@/components/bible/plans/startFamilyFoundationsPlan';
import { useReadingPlan } from '@/components/bible/hooks/useReadingPlan';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import BooksTab from '@/components/customPlan/BooksTab';
import ThemesTab from '@/components/customPlan/ThemesTab';
import PeopleTab from '@/components/customPlan/PeopleTab';
import CharacterDetailCard from '@/components/customPlan/CharacterDetailCard';
import ThemeDetailCard from '@/components/customPlan/ThemeDetailCard';

// Display names for themed plans (also the saved plan name).
const THEME_NAMES = {
  LEADERSHIP_INTENSIVE: 'Leadership Intensive',
  WISDOM_PLUNGE: 'Wisdom Plunge',
  INTENTIONAL_MOTHERHOOD: 'The Intentional Mom',
  GODLY_MAN: 'The Godly Man',
  LIVE_WITH_PURPOSE: 'Live With Purpose',
  KNOW_KING_DAVID: 'Know King David',
  HEART_OF_GOD: 'Heart of God',
  WHO_IS_JESUS: 'Who Is Jesus',
  CHRONOLOGICAL_OT_JOURNEY: 'Chronological Old Testament Journey',
  CHRONOLOGICAL_NT_JOURNEY: 'Chronological New Testament Journey',
  TWELVE_VOICES_ONE_HOLY_GOD: '12 Voices · 1 Holy God',
  WARRIORS_OF_GOD: 'Warriors of God',
  BATTLE_IS_THE_LORDS: "The Battle Is the LORD's",
  FAMOUS_PRAYERS: 'Famous Prayers',
};

export default function CustomPlanBuilder() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const todayKey = getDateKey();

  // Check if coming from PlanDetail with preset
  const presetId = new URLSearchParams(location.search).get('preset');
  const preset = presetId ? PLAN_PRESETS.find(p => p.id === presetId) : null;

  // Check if editing an existing custom plan
  const existingPlan = location.state?.existingPlan || null;

  // The reader's active plan. Starting a new plan switches it over rather than
  // adding a second one, after a quick confirmation.
  const { data: activePlan } = useReadingPlan(user?.id);
  const currentPlan = existingPlan || activePlan || null;
  const replacingPlan = !existingPlan && activePlan?.id ? activePlan : null;
  const currentPlanName = replacingPlan
    ? (replacingPlan.name || PLAN_PRESETS.find((p) => p.scope === replacingPlan.scope)?.name || 'your current plan')
    : '';
  const [switchPrompt, setSwitchPrompt] = useState(null); // { newName, run }
  const confirmThenStart = (newName, run) => {
    if (replacingPlan) setSwitchPrompt({ newName, run });
    else run();
  };

  // Map plan name back to theme key for pre-selection
  const NAME_TO_THEME = {
    'Leadership Intensive': 'LEADERSHIP_INTENSIVE',
    'Wisdom Plunge': 'WISDOM_PLUNGE',
    'The Intentional Mom': 'INTENTIONAL_MOTHERHOOD',
    'The Godly Man': 'GODLY_MAN',
    'Live With Purpose': 'LIVE_WITH_PURPOSE',
    'Know King David': 'KNOW_KING_DAVID',
    'Heart of God': 'HEART_OF_GOD',
    'Who Is Jesus': 'WHO_IS_JESUS',
    'Chronological Old Testament Journey': 'CHRONOLOGICAL_OT_JOURNEY',
    'Chronological New Testament Journey': 'CHRONOLOGICAL_NT_JOURNEY',
    '12 Voices · 1 Holy God': 'TWELVE_VOICES_ONE_HOLY_GOD',
    'Warriors of God': 'WARRIORS_OF_GOD',
    "The Battle Is the LORD's": 'BATTLE_IS_THE_LORDS',
    'Famous Prayers': 'FAMOUS_PRAYERS',
  };
  const existingThemeKey = existingPlan?.name ? NAME_TO_THEME[existingPlan.name] : null;

  // Map preset to theme key - use scope directly (already uppercase)
  const getThemeKeyFromPreset = (preset) => {
    if (!preset) return null;
    return preset.scope;
  };

  // Tab state - preserve from navigation state or default to 'themes'
  const [activeTab, setActiveTab] = useState(() => {
    const savedTab = location.state?.activeTab;
    if (savedTab) return savedTab;
    if (existingThemeKey === 'TWELVE_VOICES_ONE_HOLY_GOD') return 'people';
    if (existingThemeKey) return 'themes';
    return 'themes';
  });

  // Selection state - preserve selectedPresetId for 12 Voices
  const [selectedPresetId, setSelectedPresetId] = useState(() => {
    if (location.state?.selectedPresetId) return location.state.selectedPresetId;
    if (existingThemeKey === 'TWELVE_VOICES_ONE_HOLY_GOD') return 'TWELVE_VOICES_ONE_HOLY_GOD';
    return null;
  });
  const [selectedBooks, setSelectedBooks] = useState([]);
  const [selectedTheme, setSelectedTheme] = useState(() => {
    if (existingThemeKey && existingThemeKey !== 'TWELVE_VOICES_ONE_HOLY_GOD') return existingThemeKey;
    return getThemeKeyFromPreset(preset);
  });
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [characterDetailOpen, setCharacterDetailOpen] = useState(false);
  const [selectedCharacterForDetail, setSelectedCharacterForDetail] = useState(null);
  const [themeDetailOpen, setThemeDetailOpen] = useState(false);
  const [selectedThemeForDetail, setSelectedThemeForDetail] = useState(null);

  // Timeframe state
  const [timeframeMode, setTimeframeMode] = useState('finishIn'); // 'finishIn' or 'dateRange'
  const [finishInDays, setFinishInDays] = useState(() => {
    if (existingPlan?.startDate && existingPlan?.endDate) {
      const days = Math.ceil((new Date(existingPlan.endDate) - new Date(existingPlan.startDate)) / (1000 * 60 * 60 * 24)) + 1;
      return days > 0 ? days : 30;
    }
    if (preset && preset.scope) {
      const chapterList = CURATED_PLANS[preset.scope] || [];
      const chaptersPerDay = preset.chaptersPerDay || 4;
      return Math.ceil(chapterList.length / chaptersPerDay);
    }
    return 30;
  });
  const [startDate, setStartDate] = useState(todayKey);
  const [startTomorrow, setStartTomorrow] = useState(false);
  const [endDate, setEndDate] = useState(addDaysKey(todayKey, 30));

  // Options state
  const [skipSundays, setSkipSundays] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [maxPerDay, setMaxPerDay] = useState(null);

  // Confirmation state
  const [showConfirm, setShowConfirm] = useState(false);
  const [planName, setPlanName] = useState('');
  const [generatedPlan, setGeneratedPlan] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Compute effective start date
  const effectiveStartDate = useMemo(() => {
    return startTomorrow ? addDaysKey(todayKey, 1) : startDate;
  }, [startDate, startTomorrow, todayKey]);

  // Build chapter list based on active tab
  const chapterList = useMemo(() => {
    // Handle 12 Voices via selectedPresetId (treated as theme but selection persists in People)
    if (selectedPresetId === 'TWELVE_VOICES_ONE_HOLY_GOD') {
      return CURATED_PLANS['TWELVE_VOICES_ONE_HOLY_GOD'] || [];
    }

    if (activeTab === 'books') {
      if (selectedBooks.length === 0) return [];
      
      const chapters = [];
      BIBLE_BOOKS.forEach(book => {
        if (selectedBooks.includes(book.name)) {
          for (let ch = 1; ch <= book.chapters; ch++) {
            chapters.push({ bookName: book.name, chapter: ch });
          }
        }
      });
      return chapters;
    }

    if (activeTab === 'themes') {
      if (!selectedTheme) return [];
      return CURATED_PLANS[selectedTheme] || [];
    }

    if (activeTab === 'people') {
      if (!selectedPerson) return [];
      return flattenCharacterSections(selectedPerson);
    }

    return [];
  }, [activeTab, selectedBooks, selectedTheme, selectedPerson, selectedPresetId]);

  // Calculate live summary
  const liveSummary = useMemo(() => {
    if (chapterList.length === 0) {
      return { totalChapters: 0, readingDays: 0, autoPace: 0, projectedFinish: null };
    }

    try {
      const timeframe = timeframeMode === 'finishIn'
        ? { mode: 'finishIn', days: finishInDays }
        : { mode: 'dateRange', endDate };

      const result = generatePlanSchedule({
        chapterList,
        startDate: effectiveStartDate,
        timeframe,
        skipSundays,
        maxPerDay: showAdvanced ? maxPerDay : null,
      });

      return result.summary;
    } catch (error) {
      return { totalChapters: chapterList.length, readingDays: 0, autoPace: 0, projectedFinish: null };
    }
  }, [chapterList, effectiveStartDate, timeframeMode, finishInDays, endDate, skipSundays, showAdvanced, maxPerDay]);

  // Generate preview (first 7 days)
  const previewDays = useMemo(() => {
    if (chapterList.length === 0) return [];

    try {
      const timeframe = timeframeMode === 'finishIn'
        ? { mode: 'finishIn', days: finishInDays }
        : { mode: 'dateRange', endDate };

      const result = generatePlanSchedule({
        chapterList,
        startDate: effectiveStartDate,
        timeframe,
        skipSundays,
        maxPerDay: showAdvanced ? maxPerDay : null,
      });

      return result.planDays.slice(0, 7);
    } catch (error) {
      return [];
    }
  }, [chapterList, effectiveStartDate, timeframeMode, finishInDays, endDate, skipSundays, showAdvanced, maxPerDay]);

  const handleGeneratePlan = () => {
    if (chapterList.length === 0) {
      toast.error('Please select books, a theme, or a person');
      return;
    }

    try {
      const timeframe = timeframeMode === 'finishIn'
        ? { mode: 'finishIn', days: finishInDays }
        : { mode: 'dateRange', endDate };

      const result = generatePlanSchedule({
        chapterList,
        startDate: effectiveStartDate,
        timeframe,
        skipSundays,
        maxPerDay: showAdvanced ? maxPerDay : null,
      });

      setGeneratedPlan(result);

      // Auto-generate plan name
          let autoName = '';
          if (selectedPresetId === 'TWELVE_VOICES_ONE_HOLY_GOD') {
            autoName = '12 Voices · 1 Holy God';
          } else if (activeTab === 'books') {
            autoName = selectedBooks.length === 1
              ? selectedBooks[0]
              : `${selectedBooks.length} Books`;
          } else if (activeTab === 'themes') {
            const themeName = {
              LEADERSHIP_INTENSIVE: 'Leadership Intensive',
              WISDOM_PLUNGE: 'Wisdom Plunge',
              INTENTIONAL_MOTHERHOOD: 'The Intentional Mom',
              GODLY_MAN: 'The Godly Man',
              LIVE_WITH_PURPOSE: 'Live With Purpose',
              KNOW_KING_DAVID: 'Know King David',
              HEART_OF_GOD: 'Heart of God',
              WHO_IS_JESUS: 'Who Is Jesus',
              CHRONOLOGICAL_OT_JOURNEY: 'Chronological Old Testament Journey',
              CHRONOLOGICAL_NT_JOURNEY: 'Chronological New Testament Journey',
              WARRIORS_OF_GOD: 'Warriors of God',
              BATTLE_IS_THE_LORDS: "The Battle Is the LORD's",
              FAMOUS_PRAYERS: 'Famous Prayers',
            }[selectedTheme];
            autoName = themeName || 'Theme Plan';
      } else if (activeTab === 'people') {
        autoName = selectedPerson;
      }
      setPlanName(autoName);

      setShowConfirm(true);
    } catch (error) {
      toast.error(error.message || 'Failed to generate plan');
    }
  };

  const handleConfirm = async () => {
    if (!planName.trim()) {
      toast.error('Please enter a plan name');
      return;
    }

    setIsSaving(true);

    try {
      if (!user?.id) { toast.error('Please log in again'); return; }

      // Editing keeps the plan's scope; a new plan (or a switch) is CUSTOM.
      await savePlan({
        userId: user.id,
        currentPlan,
        planData: {
          name: planName,
          ...(existingPlan?.id ? {} : { scope: 'CUSTOM' }),
          startDate: effectiveStartDate,
          endDate: generatedPlan.summary.projectedFinish,
          chaptersPerDay: generatedPlan.summary.autoPace,
        },
        planDays: generatedPlan.planDays,
      });

      toast.success(existingPlan?.id ? 'Plan updated!' : 'Custom plan created!');
      
      // Refresh the page to load the new active plan
      window.location.href = createPageUrl('Home');
    } catch (error) {
      console.error('Failed to save plan:', error);
      toast.error('Failed to save plan');
    } finally {
      setIsSaving(false);
    }
  };

  if (showConfirm && generatedPlan) {
    return (
      <div className="min-h-screen bg-background p-6 pb-32">
        <div className="max-w-lg mx-auto">
          <div className="flex items-center gap-3 mb-6">
            <button onClick={() => setShowConfirm(false)} className="text-muted-foreground">
              <ChevronLeft className="w-6 h-6" />
            </button>
            <h1 className="text-2xl font-bold text-foreground">{existingPlan?.id ? 'Update Plan' : 'Confirm Plan'}</h1>
          </div>

          <div className="space-y-6">
            <div>
              <Label htmlFor="planName">Plan Name</Label>
              <Input
                id="planName"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Enter plan name"
                className="mt-2"
              />
            </div>

            <div className="bg-muted/50 rounded-lg p-4 space-y-2">
              <div className="text-sm text-muted-foreground">Total Chapters</div>
              <div className="text-2xl font-bold text-foreground">{generatedPlan.summary.totalChapters}</div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <div className="text-xs text-muted-foreground">Reading Days</div>
                <div className="text-lg font-bold text-foreground mt-1">{generatedPlan.summary.readingDays}</div>
              </div>
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <div className="text-xs text-muted-foreground">Per Day</div>
                <div className="text-lg font-bold text-foreground mt-1">{generatedPlan.summary.autoPace}</div>
              </div>
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <div className="text-xs text-muted-foreground">Finish</div>
                <div className="text-lg font-bold text-foreground mt-1">
                  {new Date(generatedPlan.summary.projectedFinish).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </div>
              </div>
            </div>

            <div>
              <div className="text-sm font-semibold text-foreground mb-2">Preview (First 7 Days)</div>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {generatedPlan.planDays.slice(0, 7).map((day, idx) => (
                  <div key={idx} className="bg-card border border-border rounded-lg p-3">
                    <div className="text-xs text-muted-foreground mb-1">{formatDateLong(day.date)}</div>
                    <div className="text-sm text-foreground">
                      {day.assignments.map((a, i) => (
                        <span key={i}>
                          {a.bookName} {a.chapter}
                          {i < day.assignments.length - 1 ? ', ' : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {replacingPlan && (
              <p className="text-sm text-muted-foreground rounded-lg border border-border px-3 py-2.5" data-switch-note>
                This replaces <span className="font-semibold text-foreground">{currentPlanName}</span>. Your reading history, streak and badges stay.
              </p>
            )}
            <Button onClick={handleConfirm} disabled={isSaving} className="w-full">
              {isSaving ? (existingPlan?.id ? 'Updating...' : 'Creating Plan...') : (existingPlan?.id ? 'Update Plan' : 'Create Plan')}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6 pb-32">
      <div className="max-w-lg mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <button onClick={() => navigate(-1)} className="text-muted-foreground">
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-2xl font-bold text-foreground">Custom Plan Builder</h1>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="themes">Themes</TabsTrigger>
            <TabsTrigger value="people">People</TabsTrigger>
            <TabsTrigger value="books">Books</TabsTrigger>
          </TabsList>

          <TabsContent value="themes" className="space-y-4">
            <ThemesTab 
              selectedTheme={selectedTheme}
              onThemeClick={(themeKey) => {
                setSelectedThemeForDetail(themeKey);
                setThemeDetailOpen(true);
              }}
            />
          </TabsContent>

          <TabsContent value="people" className="space-y-4">
            <PeopleTab 
              selectedPerson={selectedPresetId === 'TWELVE_VOICES_ONE_HOLY_GOD' ? 'TWELVE_VOICES_ONE_HOLY_GOD' : selectedPerson}
              onPersonClick={(characterKey) => {
                if (characterKey === 'TWELVE_VOICES_ONE_HOLY_GOD') {
                  setSelectedThemeForDetail(characterKey);
                  setThemeDetailOpen(true);
                } else {
                  setSelectedCharacterForDetail(characterKey);
                  setCharacterDetailOpen(true);
                }
              }}
            />
          </TabsContent>

          <TabsContent value="books" className="space-y-4">
            <BooksTab selectedBooks={selectedBooks} onBooksChange={setSelectedBooks} />
          </TabsContent>
        </Tabs>

        {/* Character Detail Card */}
        <CharacterDetailCard
          open={characterDetailOpen}
          onClose={() => {
            setCharacterDetailOpen(false);
            setSelectedCharacterForDetail(null);
          }}
          characterKey={selectedCharacterForDetail}
          onConfirm={(characterKey) => {
            setSelectedPerson(characterKey);
            const chapterList = flattenCharacterSections(characterKey);
            const recommendedDays = Math.ceil(chapterList.length / 2);
            setFinishInDays(recommendedDays);
          }}
          onStartPlan={(characterKey) => confirmThenStart(characterKey, async () => {
            setIsSaving(true);
            try {
              if (!user?.id) { toast.error('Please log in again'); return; }
              const chapterList = flattenCharacterSections(characterKey);

              const recommendedDays = Math.ceil(chapterList.length / 2);
              setFinishInDays(recommendedDays);
              const timeframe = { mode: 'finishIn', days: recommendedDays };

              const result = generatePlanSchedule({
                chapterList,
                startDate: effectiveStartDate,
                timeframe,
                skipSundays: false,
                maxPerDay: null,
              });

              await savePlan({
                userId: user.id,
                currentPlan: replacingPlan,
                planData: {
                  name: characterKey,
                  scope: 'CUSTOM',
                  startDate: effectiveStartDate,
                  endDate: result.summary.projectedFinish,
                  chaptersPerDay: result.summary.autoPace,
                },
                planDays: result.planDays,
              });

              toast.success('Plan started!');
              window.location.href = createPageUrl('Home');
            } catch (error) {
              console.error('Failed to start plan:', error);
              toast.error('Failed to start plan');
            } finally {
              setIsSaving(false);
            }
          })}
        />

        {/* Theme Detail Card */}
        <ThemeDetailCard
          open={themeDetailOpen}
          onClose={() => {
            setThemeDetailOpen(false);
            setSelectedThemeForDetail(null);
          }}
          themeKey={selectedThemeForDetail}
          onConfirm={(themeKey) => {
            if (themeKey === 'TWELVE_VOICES_ONE_HOLY_GOD') {
              // Special handling for 12 Voices - keep People tab active, set presetId
              setSelectedPresetId('TWELVE_VOICES_ONE_HOLY_GOD');
              setActiveTab('people');
            } else {
              setSelectedTheme(themeKey);
              setActiveTab('themes'); // Ensure we're on themes tab
            }
            const chapterList = CURATED_PLANS[themeKey] || [];
            // 12 Voices, Chronological OT/NT use 4 ch/day, others use 2
            const chaptersPerDay = (themeKey === 'CHRONOLOGICAL_OT_JOURNEY' || themeKey === 'CHRONOLOGICAL_NT_JOURNEY' || themeKey === 'TWELVE_VOICES_ONE_HOLY_GOD') ? 4 : 2;
            const recommendedDays = Math.ceil(chapterList.length / chaptersPerDay);
            setFinishInDays(recommendedDays);
          }}
          onStartPlan={(themeKey) => {
            // Already in the 2027 plan: nothing to change.
            if (themeKey === FF_THEME_KEY && isFamilyFoundationsPlan(activePlan)) {
              toast.success("You're already in the 2027 plan!");
              navigate(createPageUrl('Home'));
              return;
            }
            const newName = themeKey === FF_THEME_KEY ? FF_PLAN_NAME : (THEME_NAMES[themeKey] || themeKey);
            confirmThenStart(newName, async () => {
            setIsSaving(true);
            try {
              if (!user?.id) { toast.error('Please log in again'); return; }

              // Family Foundations 2027 runs on fixed calendar dates: one reading day per
              // Monday–Saturday of 2027, whatever day someone joins.
              if (themeKey === FF_THEME_KEY) {
                await startFamilyFoundationsPlan({ userId: user.id, currentPlan: replacingPlan });
                toast.success('You joined the 2027 plan!');
                window.location.href = createPageUrl('Home');
                return;
              }

              const chapterList = CURATED_PLANS[themeKey] || [];

              // 12 Voices, Chronological OT/NT use 4 ch/day, others use 2
              const chaptersPerDay = (themeKey === 'CHRONOLOGICAL_OT_JOURNEY' || themeKey === 'CHRONOLOGICAL_NT_JOURNEY' || themeKey === 'TWELVE_VOICES_ONE_HOLY_GOD') ? 4 : 2;
              const recommendedDays = Math.ceil(chapterList.length / chaptersPerDay);
              setFinishInDays(recommendedDays);
              const timeframe = { mode: 'finishIn', days: recommendedDays };

              const result = generatePlanSchedule({
                chapterList,
                startDate: effectiveStartDate,
                timeframe,
                skipSundays: false,
                maxPerDay: null,
              });

              await savePlan({
                userId: user.id,
                currentPlan: replacingPlan,
                planData: {
                  name: newName,
                  scope: 'CUSTOM',
                  startDate: effectiveStartDate,
                  endDate: result.summary.projectedFinish,
                  chaptersPerDay: result.summary.autoPace,
                },
                planDays: result.planDays,
              });

              toast.success('Plan started!');
              window.location.href = createPageUrl('Home');
              } catch (error) {
              console.error('Failed to start plan:', error);
              toast.error('Failed to start plan');
              } finally {
              setIsSaving(false);
              }
            });
          }}
        />

        {/* Switching plans: one active plan at a time */}
        <AlertDialog open={!!switchPrompt} onOpenChange={(open) => { if (!open) setSwitchPrompt(null); }}>
          <AlertDialogContent className="max-w-sm rounded-2xl" data-switch-dialog>
            <AlertDialogHeader>
              <AlertDialogTitle>Switch to {switchPrompt?.newName}?</AlertDialogTitle>
              <AlertDialogDescription>
                Your current plan, <span className="font-semibold text-foreground">{currentPlanName}</span>, will end. Your reading history, streak and badges stay.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep Current Plan</AlertDialogCancel>
              <AlertDialogAction onClick={() => { const run = switchPrompt?.run; setSwitchPrompt(null); run?.(); }}>
                Switch Plans
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

              {/* Timeframe */}
        <div className="mt-6 space-y-4">
          <h3 className="text-sm font-semibold text-foreground">Timeframe</h3>

          <div className="flex items-center gap-2">
            <Switch
              checked={startTomorrow}
              onCheckedChange={setStartTomorrow}
            />
            <Label>Start tomorrow</Label>
          </div>

          <div className="space-y-2">
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={timeframeMode === 'finishIn' ? 'default' : 'outline'}
                onClick={() => setTimeframeMode('finishIn')}
                className="flex-1"
              >
                Number of Days
              </Button>
              <Button
                size="sm"
                variant={timeframeMode === 'dateRange' ? 'default' : 'outline'}
                onClick={() => setTimeframeMode('dateRange')}
                className="flex-1"
              >
                Date range
              </Button>
            </div>

            {timeframeMode === 'finishIn' && (
              <>
                <div className="flex flex-wrap gap-2">
                  {[7, 14, 30, 60, 90, 180, 365].map(days => (
                    <Button
                      key={days}
                      size="sm"
                      variant={finishInDays === days ? 'default' : 'outline'}
                      onClick={() => setFinishInDays(days)}
                    >
                      {days}d
                    </Button>
                  ))}
                </div>
                <Input
                  type="number"
                  value={finishInDays}
                  onChange={(e) => setFinishInDays(parseInt(e.target.value) || 30)}
                  placeholder="Custom days"
                />
              </>
            )}

            {timeframeMode === 'dateRange' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Start Date</Label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">End Date</Label>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Options */}
        <div className="mt-6 space-y-4">
          <h3 className="text-sm font-semibold text-foreground">Options</h3>

          <div className="flex items-center gap-2">
            <Switch checked={skipSundays} onCheckedChange={setSkipSundays} />
            <Label>Skip Sundays</Label>
          </div>

          <div>
            <div className="text-sm text-muted-foreground mb-2">
              Auto pace: ~{liveSummary.autoPace} chapters/day
            </div>

            <div className="flex items-center gap-2 mb-2">
              <Switch checked={showAdvanced} onCheckedChange={setShowAdvanced} />
              <Label>Advanced</Label>
            </div>

            {showAdvanced && (
              <div>
                <Label className="text-xs">Max chapters/day (1-10)</Label>
                <Input
                  type="number"
                  min="1"
                  max="10"
                  value={maxPerDay || ''}
                  onChange={(e) => setMaxPerDay(e.target.value ? parseInt(e.target.value) : null)}
                  placeholder="No limit"
                  className="mt-1"
                />
              </div>
            )}
          </div>
        </div>

        {/* Live Summary */}
        <div className="mt-6 bg-muted/50 rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-foreground">Plan Summary</h3>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div>
              <div className="text-xs text-muted-foreground">Total Chapters</div>
              <div className="text-lg font-bold text-foreground">{liveSummary.totalChapters}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Reading Days</div>
              <div className="text-lg font-bold text-foreground">{liveSummary.readingDays}</div>
            </div>
          </div>
          {liveSummary.projectedFinish && (
            <div className="text-xs text-muted-foreground text-center">
              Finish: {formatDateLong(liveSummary.projectedFinish)}
            </div>
          )}
        </div>

        {/* Preview */}
        {previewDays.length > 0 && (
          <div className="mt-6">
            <h3 className="text-sm font-semibold text-foreground mb-3">Preview (First 7 Days)</h3>
            <div className="space-y-2">
              {previewDays.map((day, idx) => (
                <div key={idx} className="bg-card border border-border rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">
                    Day {idx + 1} • {formatDateLong(day.date)}
                  </div>
                  <div className="text-sm text-foreground">
                    {day.assignments.map((a, i) => (
                      <span key={i}>
                        {a.bookName} {a.chapter}
                        {i < day.assignments.length - 1 ? ', ' : ''}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Selection Warning */}
        {chapterList.length === 0 && (
          <div className="mt-6 p-3 rounded-lg bg-muted/50 text-sm text-muted-foreground text-center">
            Select a plan to continue
          </div>
        )}

        {/* Generate Button */}
        <Button
          onClick={handleGeneratePlan}
          disabled={chapterList.length === 0}
          className="w-full mt-6"
        >
          Generate Plan
        </Button>
      </div>
    </div>
  );
}