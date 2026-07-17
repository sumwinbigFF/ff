import { useGetActivity } from "@workspace/api-client-react";
import { formatTimeAgo } from "@/lib/utils";
import { Heart, MessageCircle, Flame, Trophy, Bookmark, ChefHat } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Activity() {
  const { data, isLoading } = useGetActivity();

  return (
    <div className="h-full w-full bg-black text-white overflow-y-auto pb-24">
      <div className="px-4 pt-12 pb-4 sticky top-0 bg-black/80 backdrop-blur-xl border-b border-white/10 z-10">
        <h1 className="text-2xl font-display font-bold">Activity</h1>
      </div>

      <div className="flex flex-col">
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
             <div key={i} className="p-4 border-b border-white/5 flex gap-4 animate-pulse">
               <div className="w-12 h-12 rounded-full bg-white/10" />
               <div className="flex-1 space-y-2 py-1">
                 <div className="h-4 bg-white/10 rounded w-3/4" />
                 <div className="h-3 bg-white/10 rounded w-1/4" />
               </div>
             </div>
          ))
        ) : data?.items?.length ? (
          data.items.map((item) => (
            <ActivityRow key={item.id} item={item} />
          ))
        ) : (
          <div className="p-8 text-center text-white/50">
            <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4">
              <BellOff size={24} />
            </div>
            <p>No activity yet.</p>
            <p className="text-sm mt-1">When someone interacts with your posts, it will show up here.</p>
          </div>
        )}
        
        {/* Placeholder mock data if API is empty but we want to show UI */}
        {!isLoading && (!data || data.items.length === 0) && (
           <>
             <MockActivityRow type="vote" message="voted on your Smash Burger battle" user="grillguy" time="2m" />
             <MockActivityRow type="comment" message="commented: 'That looks insane!'" user="foodie_nyc" time="1h" />
             <MockActivityRow type="save" message="saved your Rigatoni recipe" user="pasta_lover" time="3h" />
             <MockActivityRow type="battle" message="challenged you to a battle!" user="chef_mario" time="1d" />
           </>
        )}
      </div>
    </div>
  );
}

function MockActivityRow({ type, message, user, time }: { type: string, message: string, user: string, time: string }) {
  const getIcon = () => {
    switch (type) {
      case 'vote': return <Flame size={16} className="text-primary" />;
      case 'comment': return <MessageCircle size={16} className="text-blue-400" />;
      case 'save': return <Bookmark size={16} className="text-emerald-400" />;
      case 'battle': return <Trophy size={16} className="text-purple-400" />;
      default: return <Heart size={16} className="text-red-400" />;
    }
  };

  return (
    <div className="p-4 border-b border-white/5 flex gap-4 hover:bg-white/5 cursor-pointer transition-colors">
      <div className="relative">
        <div className="w-12 h-12 rounded-full bg-zinc-800 overflow-hidden border border-white/10">
          <img src={`https://api.dicebear.com/7.x/notionists/svg?seed=${user}`} alt="" className="w-full h-full" />
        </div>
        <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-zinc-900 border border-black flex items-center justify-center shadow-lg">
          {getIcon()}
        </div>
      </div>
      <div className="flex-1 flex flex-col justify-center">
        <p className="text-sm">
          <span className="font-bold">@{user}</span> {message}
        </p>
        <span className="text-xs text-white/50 mt-0.5">{time} ago</span>
      </div>
    </div>
  );
}

function ActivityRow({ item }: { item: any }) {
  const getIcon = () => {
    switch (item.type) {
      case 'vote_received': return <Flame size={16} className="text-primary" />;
      case 'comment_reply': return <MessageCircle size={16} className="text-blue-400" />;
      case 'recipe_saved': return <Bookmark size={16} className="text-emerald-400" />;
      case 'battle_challenged': return <Trophy size={16} className="text-purple-400" />;
      default: return <Heart size={16} className="text-red-400" />;
    }
  };

  return (
    <div className={cn("p-4 border-b border-white/5 flex gap-4 hover:bg-white/5 cursor-pointer transition-colors", !item.read && "bg-primary/5")}>
      <div className="relative">
        <div className="w-12 h-12 rounded-full bg-zinc-800 overflow-hidden border border-white/10">
          {item.fromAvatarUrl ? (
            <img src={item.fromAvatarUrl} alt="" className="w-full h-full object-cover" />
          ) : (
             <img src={`https://api.dicebear.com/7.x/notionists/svg?seed=${item.fromUsername || 'user'}`} alt="" className="w-full h-full" />
          )}
        </div>
        <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-zinc-900 border border-black flex items-center justify-center shadow-lg">
          {getIcon()}
        </div>
      </div>
      <div className="flex-1 flex flex-col justify-center">
        <p className="text-sm">
          {item.fromUsername && <span className="font-bold">@{item.fromUsername} </span>}
          {item.message}
        </p>
        <span className="text-xs text-primary mt-0.5">{formatTimeAgo(item.createdAt)}</span>
      </div>
      {item.postId && (
        <div className="w-12 h-12 rounded-lg bg-zinc-800 flex-shrink-0 overflow-hidden border border-white/10">
           {/* Thumbnail would go here */}
           <div className="w-full h-full bg-white/10" />
        </div>
      )}
    </div>
  );
}

function BellOff(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5" />
      <path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      <path d="m2 2 20 20" />
    </svg>
  )
}
