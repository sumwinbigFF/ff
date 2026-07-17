import { useState } from "react";
import { useSavePreferences, useGetMe } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { Flame } from "lucide-react";

const CUISINES = ["Italian", "Mexican", "Japanese", "Korean", "Thai", "Indian", "Chinese", "Mediterranean", "American", "BBQ"];
const INTERESTS = ["High Protein", "Meal Prep", "Date Night", "Cheap Meals", "Desserts", "Street Food", "Fine Dining", "Air Fryer"];

export default function Onboarding() {
  const [step, setStep] = useState(1);
  const [selectedCuisines, setSelectedCuisines] = useState<string[]>([]);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [, setLocation] = useLocation();
  const savePrefsMutation = useSavePreferences();
  const { refetch: refetchMe } = useGetMe();

  const toggleSelection = (item: string, list: string[], setList: (v: string[]) => void) => {
    if (list.includes(item)) setList(list.filter(i => i !== item));
    else setList([...list, item]);
  };

  const handleFinish = async () => {
    await savePrefsMutation.mutateAsync({
      data: {
        cuisineTags: selectedCuisines,
        interestTags: selectedInterests,
        dietaryTags: [],
        localTags: []
      }
    });
    await refetchMe();
    setLocation("/");
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col bg-black text-white px-6 pt-12 pb-8 relative overflow-hidden">
      {/* Progress */}
      <div className="flex gap-2 w-full max-w-sm mx-auto mb-8 relative z-10">
        {[1, 2].map((i) => (
          <div key={i} className={cn("h-1.5 flex-1 rounded-full", step >= i ? "bg-primary" : "bg-white/10")} />
        ))}
      </div>

      <div className="flex-1 w-full max-w-sm mx-auto flex flex-col relative z-10">
        {step === 1 && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="flex-1 flex flex-col">
            <h1 className="text-3xl font-display font-bold mb-2">What's your flavor?</h1>
            <p className="text-muted-foreground mb-8 text-sm">Select cuisines to tune your feed.</p>
            
            <div className="flex flex-wrap gap-3 mt-4">
              {CUISINES.map((c) => (
                <button
                  key={c}
                  onClick={() => toggleSelection(c, selectedCuisines, setSelectedCuisines)}
                  className={cn(
                    "px-5 py-2.5 rounded-full text-sm font-medium transition-all border",
                    selectedCuisines.includes(c) 
                      ? "bg-primary border-primary text-primary-foreground" 
                      : "bg-white/5 border-white/10 text-white hover:bg-white/10"
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="flex-1 flex flex-col">
            <h1 className="text-3xl font-display font-bold mb-2">How do you eat?</h1>
            <p className="text-muted-foreground mb-8 text-sm">Pick interests to see relevant battles and dishes.</p>
            
            <div className="flex flex-wrap gap-3 mt-4">
              {INTERESTS.map((i) => (
                <button
                  key={i}
                  onClick={() => toggleSelection(i, selectedInterests, setSelectedInterests)}
                  className={cn(
                    "px-5 py-2.5 rounded-full text-sm font-medium transition-all border",
                    selectedInterests.includes(i) 
                      ? "bg-primary border-primary text-primary-foreground" 
                      : "bg-white/5 border-white/10 text-white hover:bg-white/10"
                  )}
                >
                  {i}
                </button>
              ))}
            </div>
          </motion.div>
        )}

        <div className="mt-auto pt-8">
          <Button 
            size="lg" 
            className="w-full h-14 text-lg rounded-2xl"
            onClick={() => step === 1 ? setStep(2) : handleFinish()}
            disabled={savePrefsMutation.isPending || (step === 1 && selectedCuisines.length === 0) || (step === 2 && selectedInterests.length === 0)}
          >
            {step === 1 ? "Continue" : "Start Scrolling"}
          </Button>
        </div>
      </div>
    </div>
  );
}
