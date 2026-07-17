import { useGetProfile, useGetProfileStats, useGetPosts, useGetSaves, useLogout } from "@workspace/api-client-react";
import { Settings, LogOut, Grid, Bookmark, Trophy, Flame } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";

export default function Profile() {
  const { data: profile } = useGetProfile();
  const { data: stats } = useGetProfileStats();
  const logout = useLogout();
  const [, setLocation] = useLocation();

  const handleLogout = async () => {
    await logout.mutateAsync({});
    setLocation("/login");
  };

  const username = profile?.username || "user";
  const bio = profile?.bio || "Food enthusiast. Let's settle some debates.";

  return (
    <div className="h-full w-full bg-black text-white overflow-y-auto pb-24">
      {/* Header */}
      <div className="px-4 pt-12 pb-4 flex items-center justify-between sticky top-0 bg-black/80 backdrop-blur-xl z-20 border-b border-white/10">
        <h1 className="text-xl font-bold">@{username}</h1>
        <div className="flex items-center gap-4">
          <button className="text-white/70 hover:text-white transition-colors">
            <Settings size={22} />
          </button>
          <button onClick={handleLogout} className="text-white/70 hover:text-destructive transition-colors">
            <LogOut size={22} />
          </button>
        </div>
      </div>

      <div className="px-4 py-6">
        <div className="flex items-center gap-6 mb-6">
          <div className="w-24 h-24 rounded-full border-2 border-primary overflow-hidden p-1 relative">
            <div className="w-full h-full rounded-full overflow-hidden bg-zinc-800">
               {profile?.avatarUrl ? (
                 <img src={profile.avatarUrl} alt="" className="w-full h-full object-cover" />
               ) : (
                 <img src={`https://api.dicebear.com/7.x/notionists/svg?seed=${username}`} alt="" className="w-full h-full" />
               )}
            </div>
            {/* Level Badge */}
            <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-[10px] font-bold px-2 py-0.5 rounded-full border border-black shadow-lg uppercase tracking-wider">
              {profile?.skillLevel || "Novice"}
            </div>
          </div>
          
          <div className="flex-1 flex justify-around">
            <div className="flex flex-col items-center">
              <span className="text-2xl font-display font-bold">{stats?.totalPosts || 0}</span>
              <span className="text-xs text-white/60">Posts</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-2xl font-display font-bold text-primary">{stats?.battleWins || 0}</span>
              <span className="text-xs text-white/60">Wins</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-2xl font-display font-bold">{stats?.savesEarned || 0}</span>
              <span className="text-xs text-white/60">Saves</span>
            </div>
          </div>
        </div>

        <div className="mb-6">
          <p className="text-sm text-white/90 leading-relaxed">{bio}</p>
          {profile?.city && (
            <p className="text-xs text-white/50 mt-1 flex items-center gap-1">📍 {profile.city}</p>
          )}
        </div>

        <Button variant="outline" className="w-full bg-transparent border-white/20 text-white hover:bg-white/10 h-10">
          Edit Profile
        </Button>
      </div>

      <Tabs defaultValue="posts" className="w-full">
        <TabsList className="w-full bg-transparent border-b border-white/10 rounded-none h-12 p-0 justify-around">
          <TabsTrigger value="posts" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none h-full text-white/50 data-[state=active]:text-white flex-1">
            <Grid size={18} />
          </TabsTrigger>
          <TabsTrigger value="saved" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none h-full text-white/50 data-[state=active]:text-white flex-1">
            <Bookmark size={18} />
          </TabsTrigger>
          <TabsTrigger value="challenges" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none h-full text-white/50 data-[state=active]:text-white flex-1">
            <Trophy size={18} />
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value="posts" className="mt-0 outline-none">
          <div className="grid grid-cols-3 gap-0.5">
             {/* Mock Posts */}
             <div className="aspect-square bg-zinc-900 relative">
               <img src="/attached_assets/generated_images/burger_battle.png" className="w-full h-full object-cover" alt="" />
               <div className="absolute top-1 right-1"><Flame size={14} className="text-primary drop-shadow" /></div>
             </div>
             <div className="aspect-square bg-zinc-900 relative">
               <img src="/attached_assets/generated_images/pasta_dish.png" className="w-full h-full object-cover" alt="" />
             </div>
             <div className="aspect-square bg-zinc-900 relative">
               <img src="/attached_assets/generated_images/ramen_bowl.png" className="w-full h-full object-cover" alt="" />
             </div>
          </div>
        </TabsContent>
        
        <TabsContent value="saved" className="mt-0 outline-none p-4 text-center">
          <p className="text-white/50 text-sm mt-8">No saved recipes yet.</p>
        </TabsContent>

        <TabsContent value="challenges" className="mt-0 outline-none p-4 text-center">
          <p className="text-white/50 text-sm mt-8">Haven't joined any challenges.</p>
        </TabsContent>
      </Tabs>
    </div>
  );
}
