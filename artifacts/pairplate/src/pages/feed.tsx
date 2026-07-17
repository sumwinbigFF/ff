import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { useGetFeed, useTrackEvent, type FeedItem, type FeedPage } from "@workspace/api-client-react";
import { Heart, MessageCircle, Bookmark, Share2, Flame } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

export default function Feed() {
  const { data, isLoading } = useGetFeed();
  const [activeIndex, setActiveIndex] = useState(0);

  if (isLoading) {
    return <div className="w-full h-full flex items-center justify-center bg-background text-primary"><Flame className="animate-bounce w-12 h-12" /></div>;
  }

  const items = data?.items || [];

  if (items.length === 0) {
    // Render placeholders if no real API data yet
    return (
      <div className="h-full w-full overflow-y-auto snap-y-mandatory snap-y hide-scrollbar bg-black">
        <FeedCardPlaceholder 
          imageUrl="/attached_assets/generated_images/burger_battle.png" 
          title="Smash Burger vs Traditional Thick Patty"
          creator="burgerking99"
          type="battle"
          isFirst
        />
        <FeedCardPlaceholder 
          imageUrl="/attached_assets/generated_images/ramen_bowl.png" 
          title="Midnight Spicy Tonkotsu"
          creator="tokyo_eats"
          type="dish"
        />
        <FeedCardPlaceholder 
          imageUrl="/attached_assets/generated_images/pasta_dish.png" 
          title="Ultimate Rigatoni Recipe"
          creator="chef_mario"
          type="recipe"
        />
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-y-auto snap-y-mandatory snap-y hide-scrollbar bg-black">
      {items.map((item, index) => (
        <FeedCardItem key={item.post.id} item={item} isActive={index === activeIndex} />
      ))}
    </div>
  );
}

function FeedCardPlaceholder({ imageUrl, title, creator, type, isFirst }: { imageUrl: string, title: string, creator: string, type: string, isFirst?: boolean }) {
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [votedA, setVotedA] = useState(false);
  const [votedB, setVotedB] = useState(false);

  return (
    <div className="relative w-full h-[100dvh] snap-center-feed bg-zinc-900 overflow-hidden flex flex-col justify-end pb-24">
      {/* Background Image */}
      <div className="absolute inset-0 z-0">
        <img src={imageUrl} alt={title} className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/0 to-black/90" />
      </div>

      {/* Content */}
      <div className="relative z-10 px-4 w-full flex items-end justify-between">
        
        {/* Left Info */}
        <div className="flex-1 pr-12 flex flex-col gap-2">
          {type === 'battle' && (
            <div className="flex items-center gap-1.5 bg-primary/20 backdrop-blur-md border border-primary/30 text-primary px-2.5 py-1 rounded-full w-fit">
              <Flame size={14} className="fill-primary" />
              <span className="text-[10px] font-bold tracking-wider uppercase">Active Battle</span>
            </div>
          )}
          <h2 className="text-3xl font-display font-bold text-white leading-tight drop-shadow-md">
            {title}
          </h2>
          <div className="flex items-center gap-2 mt-1">
            <div className="w-8 h-8 rounded-full bg-zinc-700 border border-white/20 overflow-hidden">
              <img src={`https://api.dicebear.com/7.x/notionists/svg?seed=${creator}`} alt={creator} className="w-full h-full object-cover" />
            </div>
            <span className="text-white/90 font-medium text-sm drop-shadow">@{creator}</span>
          </div>
          <p className="text-white/80 text-sm line-clamp-2 mt-1 drop-shadow">
            This looks absolutely insane. Who makes it better? Drop your thoughts below.
          </p>

          {/* Primary CTA Area based on type */}
          <div className="mt-4 w-full">
            {type === 'battle' ? (
              <div className="flex gap-3">
                <button 
                  onClick={() => { setVotedA(true); setVotedB(false); }}
                  className={cn(
                    "flex-1 py-3.5 rounded-xl font-bold font-display text-lg transition-all",
                    votedA ? "bg-primary text-primary-foreground scale-95" : "bg-white/10 backdrop-blur-md text-white border border-white/20 hover:bg-white/20"
                  )}
                >
                  {votedA ? "58% Voted" : "VOTE A"}
                </button>
                <button 
                  onClick={() => { setVotedB(true); setVotedA(false); }}
                  className={cn(
                    "flex-1 py-3.5 rounded-xl font-bold font-display text-lg transition-all",
                    votedB ? "bg-primary text-primary-foreground scale-95" : "bg-white/10 backdrop-blur-md text-white border border-white/20 hover:bg-white/20"
                  )}
                >
                  {votedB ? "42% Voted" : "VOTE B"}
                </button>
              </div>
            ) : type === 'recipe' ? (
              <button className="w-full py-3.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold font-display text-lg transition-all flex items-center justify-center gap-2">
                <Bookmark className="fill-primary-foreground" size={20} />
                SAVE RECIPE
              </button>
            ) : null}
          </div>
        </div>

        {/* Right Action Rail */}
        <div className="absolute right-4 bottom-0 pb-2 flex flex-col gap-5 items-center">
          <button className="group flex flex-col items-center gap-1" onClick={() => setLiked(!liked)}>
            <div className={cn("p-3 rounded-full backdrop-blur-md transition-all", liked ? "bg-red-500/20" : "bg-black/40")}>
              <Heart size={28} className={cn("transition-all", liked ? "fill-red-500 text-red-500 scale-110" : "text-white group-active:scale-90")} />
            </div>
            <span className="text-white text-xs font-medium drop-shadow-md">1.2k</span>
          </button>
          
          <button className="group flex flex-col items-center gap-1">
            <div className="p-3 rounded-full bg-black/40 backdrop-blur-md transition-all group-active:scale-90">
              <MessageCircle size={28} className="text-white" />
            </div>
            <span className="text-white text-xs font-medium drop-shadow-md">342</span>
          </button>
          
          <button className="group flex flex-col items-center gap-1" onClick={() => setSaved(!saved)}>
            <div className={cn("p-3 rounded-full backdrop-blur-md transition-all", saved ? "bg-primary/20" : "bg-black/40")}>
              <Bookmark size={28} className={cn("transition-all", saved ? "fill-primary text-primary scale-110" : "text-white group-active:scale-90")} />
            </div>
            <span className="text-white text-xs font-medium drop-shadow-md">89</span>
          </button>
          
          <button className="group flex flex-col items-center gap-1">
            <div className="p-3 rounded-full bg-black/40 backdrop-blur-md transition-all group-active:scale-90">
              <Share2 size={28} className="text-white" />
            </div>
            <span className="text-white text-xs font-medium drop-shadow-md">Share</span>
          </button>
        </div>

      </div>
    </div>
  );
}

function FeedCardItem({ item, isActive }: { item: FeedItem, isActive: boolean }) {
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [votedA, setVotedA] = useState(false);
  const [votedB, setVotedB] = useState(false);
  const { post, battle, primaryAction } = item;

  const isBattle = post.type === 'battle' && battle;

  return (
    <div className="relative w-full h-[100dvh] snap-center-feed bg-zinc-900 overflow-hidden flex flex-col justify-end pb-24">
      {/* Background Image - Split for battles if 2 images exist, otherwise full */}
      <div className="absolute inset-0 z-0 flex">
        {isBattle && battle.sideBMediaUrl ? (
           <>
             <div className="w-1/2 h-full"><img src={battle.sideAMediaUrl || post.mediaUrl || "/attached_assets/generated_images/burger_battle.png"} alt="Side A" className="w-full h-full object-cover" /></div>
             <div className="w-1/2 h-full border-l-4 border-black"><img src={battle.sideBMediaUrl || "/attached_assets/generated_images/pasta_dish.png"} alt="Side B" className="w-full h-full object-cover" /></div>
           </>
        ) : (
          <img src={post.mediaUrl || post.thumbnailUrl || "/attached_assets/generated_images/fine_dining.png"} alt={post.title} className="w-full h-full object-cover" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/10 to-black/90" />
      </div>

      {/* Content */}
      <div className="relative z-10 px-4 w-full flex items-end justify-between">
        
        {/* Left Info */}
        <div className="flex-1 pr-12 flex flex-col gap-2">
          {isBattle && (
            <div className="flex items-center gap-1.5 bg-primary/20 backdrop-blur-md border border-primary/30 text-primary px-2.5 py-1 rounded-full w-fit">
              <Flame size={14} className="fill-primary" />
              <span className="text-[10px] font-bold tracking-wider uppercase">Active Battle</span>
            </div>
          )}
          <h2 className="text-3xl font-display font-bold text-white leading-tight drop-shadow-md">
            {post.title}
          </h2>
          <div className="flex items-center gap-2 mt-1">
            <div className="w-8 h-8 rounded-full bg-zinc-700 border border-white/20 overflow-hidden">
              {post.creatorAvatarUrl ? (
                 <img src={post.creatorAvatarUrl} alt={post.creatorUsername} className="w-full h-full object-cover" />
              ) : (
                 <img src={`https://api.dicebear.com/7.x/notionists/svg?seed=${post.creatorUsername}`} alt={post.creatorUsername} className="w-full h-full object-cover" />
              )}
            </div>
            <span className="text-white/90 font-medium text-sm drop-shadow">@{post.creatorUsername}</span>
          </div>
          {post.caption && (
            <p className="text-white/80 text-sm line-clamp-2 mt-1 drop-shadow">
              {post.caption}
            </p>
          )}

          {/* Primary CTA Area based on type */}
          <div className="mt-4 w-full">
            {isBattle ? (
              <div className="flex gap-3">
                <button 
                  onClick={() => { setVotedA(true); setVotedB(false); }}
                  className={cn(
                    "flex-1 py-3.5 px-2 rounded-xl font-bold font-display text-base sm:text-lg transition-all line-clamp-1",
                    votedA ? "bg-primary text-primary-foreground scale-95" : "bg-white/10 backdrop-blur-md text-white border border-white/20 hover:bg-white/20"
                  )}
                >
                  {votedA ? "Voted!" : battle.sideALabel}
                </button>
                <button 
                  onClick={() => { setVotedB(true); setVotedA(false); }}
                  className={cn(
                    "flex-1 py-3.5 px-2 rounded-xl font-bold font-display text-base sm:text-lg transition-all line-clamp-1",
                    votedB ? "bg-primary text-primary-foreground scale-95" : "bg-white/10 backdrop-blur-md text-white border border-white/20 hover:bg-white/20"
                  )}
                >
                  {votedB ? "Voted!" : battle.sideBLabel}
                </button>
              </div>
            ) : post.type === 'recipe' ? (
              <button className="w-full py-3.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold font-display text-lg transition-all flex items-center justify-center gap-2">
                <Bookmark className="fill-primary-foreground" size={20} />
                SAVE RECIPE
              </button>
            ) : null}
          </div>
        </div>

        {/* Right Action Rail */}
        <div className="absolute right-4 bottom-0 pb-2 flex flex-col gap-5 items-center">
          <button className="group flex flex-col items-center gap-1" onClick={() => setLiked(!liked)}>
            <div className={cn("p-3 rounded-full backdrop-blur-md transition-all", liked ? "bg-red-500/20" : "bg-black/40")}>
              <Heart size={28} className={cn("transition-all", liked ? "fill-red-500 text-red-500 scale-110" : "text-white group-active:scale-90")} />
            </div>
            <span className="text-white text-xs font-medium drop-shadow-md">{(post.savesCount * 3) + (liked ? 1 : 0)}</span>
          </button>
          
          <button className="group flex flex-col items-center gap-1">
            <div className="p-3 rounded-full bg-black/40 backdrop-blur-md transition-all group-active:scale-90">
              <MessageCircle size={28} className="text-white" />
            </div>
            <span className="text-white text-xs font-medium drop-shadow-md">{post.commentsCount}</span>
          </button>
          
          <button className="group flex flex-col items-center gap-1" onClick={() => setSaved(!saved)}>
            <div className={cn("p-3 rounded-full backdrop-blur-md transition-all", saved ? "bg-primary/20" : "bg-black/40")}>
              <Bookmark size={28} className={cn("transition-all", saved ? "fill-primary text-primary scale-110" : "text-white group-active:scale-90")} />
            </div>
            <span className="text-white text-xs font-medium drop-shadow-md">{post.savesCount + (saved ? 1 : 0)}</span>
          </button>
          
          <button className="group flex flex-col items-center gap-1">
            <div className="p-3 rounded-full bg-black/40 backdrop-blur-md transition-all group-active:scale-90">
              <Share2 size={28} className="text-white" />
            </div>
            <span className="text-white text-xs font-medium drop-shadow-md">Share</span>
          </button>
        </div>

      </div>
    </div>
  );
}
