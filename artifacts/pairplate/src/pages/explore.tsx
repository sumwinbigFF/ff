import { useState } from "react";
import { useGetExploreShelves, useGetTrending, useGetExplore } from "@workspace/api-client-react";
import { Search, Flame, TrendingUp, Users, ChefHat } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const TOPICS = ["High protein", "Cheap meals", "Date night", "Air fryer", "BBQ", "Desserts", "Toronto", "Meal prep", "1v1 Battle", "Fine dining", "Street food"];

export default function Explore() {
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const { data: exploreResults, isLoading: searching } = useGetExplore(
    { q: search || undefined, tag: activeTag || undefined },
    { query: { enabled: !!search || !!activeTag, queryKey: ['explore', search, activeTag] } }
  );

  const { data: shelves, isLoading: loadingShelves } = useGetExploreShelves();
  const { data: trending, isLoading: loadingTrending } = useGetTrending();

  return (
    <div className="h-full w-full overflow-y-auto bg-black text-white pb-24">
      {/* Header & Search */}
      <div className="sticky top-0 z-40 bg-black/80 backdrop-blur-xl border-b border-white/10 px-4 pt-10 pb-4">
        <h1 className="text-2xl font-display font-bold mb-4">Explore</h1>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" size={20} />
          <Input 
            placeholder="Search chefs, dishes, or battles..." 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 bg-white/5 border-white/10 text-white placeholder:text-white/40 rounded-xl h-12"
          />
        </div>
      </div>

      {/* Horizontal Topic Chips */}
      <div className="flex overflow-x-auto hide-scrollbar px-4 py-4 gap-2 border-b border-white/10">
        {TOPICS.map((topic) => (
          <button
            key={topic}
            onClick={() => setActiveTag(activeTag === topic ? null : topic)}
            className={cn(
              "whitespace-nowrap px-4 py-2 rounded-full text-sm font-medium transition-all border",
              activeTag === topic 
                ? "bg-primary border-primary text-primary-foreground" 
                : "bg-white/5 border-white/10 text-white/80 hover:bg-white/10"
            )}
          >
            {topic}
          </button>
        ))}
      </div>

      {search || activeTag ? (
        <div className="p-4">
          <h2 className="text-xl font-display font-bold mb-4">Results</h2>
          {searching ? (
            <div className="animate-pulse flex space-x-4">
              <div className="rounded-xl bg-white/10 h-32 w-full"></div>
            </div>
          ) : exploreResults?.items.length ? (
            <div className="grid grid-cols-2 gap-3">
              {exploreResults.items.map((item) => (
                <div key={item.post.id} className="rounded-xl overflow-hidden bg-white/5 aspect-[3/4] relative">
                   <img src={item.post.thumbnailUrl || "https://images.unsplash.com/photo-1546069901-ba9599a7e63c"} className="w-full h-full object-cover" alt="" />
                   <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                   <div className="absolute bottom-2 left-2 right-2">
                     <p className="text-white text-xs font-bold truncate">{item.post.title}</p>
                   </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-white/50 text-sm">No results found.</p>
          )}
        </div>
      ) : (
        <div className="py-4 space-y-8">
          
          {/* Trending Shelf */}
          <div className="space-y-4">
            <div className="px-4 flex items-center justify-between">
              <h2 className="text-xl font-display font-bold flex items-center gap-2">
                <TrendingUp className="text-primary" size={20} />
                Trending Now
              </h2>
            </div>
            <div className="flex overflow-x-auto hide-scrollbar px-4 gap-4 pb-2">
              {loadingTrending ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="min-w-[140px] aspect-[3/4] rounded-xl bg-white/5 animate-pulse" />
                ))
              ) : trending?.posts.map((post) => (
                <div key={post.id} className="min-w-[140px] aspect-[3/4] rounded-xl overflow-hidden bg-white/5 relative group">
                  <img src={post.thumbnailUrl || "/attached_assets/generated_images/ramen_bowl.png"} className="w-full h-full object-cover" alt="" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                  <div className="absolute bottom-2 left-2 right-2">
                    <p className="text-white text-xs font-bold line-clamp-2">{post.title}</p>
                    <p className="text-white/60 text-[10px]">@{post.creatorUsername}</p>
                  </div>
                </div>
              ))}
              {/* Fallback if no trending */}
              {!loadingTrending && !trending?.posts.length && (
                 <>
                   <FallbackCard img="/attached_assets/generated_images/burger_battle.png" title="Smash Burgers" user="grillmaster" />
                   <FallbackCard img="/attached_assets/generated_images/pasta_dish.png" title="Rigatoni" user="pastaking" />
                   <FallbackCard img="/attached_assets/generated_images/fine_dining.png" title="Plating" user="chef_pro" />
                 </>
              )}
            </div>
          </div>

          {/* Battles Shelf */}
          <div className="space-y-4">
            <div className="px-4 flex items-center justify-between">
              <h2 className="text-xl font-display font-bold flex items-center gap-2">
                <Flame className="text-primary" size={20} />
                Active Battles
              </h2>
            </div>
            <div className="flex overflow-x-auto hide-scrollbar px-4 gap-4 pb-2">
               <div className="min-w-[280px] h-[160px] rounded-2xl overflow-hidden relative border border-primary/30">
                 <div className="absolute inset-0 flex">
                   <img src="/attached_assets/generated_images/burger_battle.png" className="w-1/2 h-full object-cover" alt="" />
                   <img src="/attached_assets/generated_images/pasta_dish.png" className="w-1/2 h-full object-cover" alt="" />
                 </div>
                 <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <div className="bg-black/80 backdrop-blur border border-white/10 px-4 py-2 rounded-xl text-center">
                      <span className="text-primary font-bold block text-sm mb-1">VS</span>
                      <span className="text-white font-display font-bold text-lg leading-tight">Burgers or Pasta?</span>
                    </div>
                 </div>
               </div>
            </div>
          </div>

        </div>
      )}
    </div>
  );
}

function FallbackCard({ img, title, user }: { img: string, title: string, user: string }) {
  return (
    <div className="min-w-[140px] aspect-[3/4] rounded-xl overflow-hidden bg-white/5 relative group">
      <img src={img} className="w-full h-full object-cover" alt="" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
      <div className="absolute bottom-2 left-2 right-2">
        <p className="text-white text-xs font-bold line-clamp-2">{title}</p>
        <p className="text-white/60 text-[10px]">@{user}</p>
      </div>
    </div>
  );
}
