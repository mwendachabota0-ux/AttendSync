import { Link } from "wouter";
import { motion } from "framer-motion";
import { Laptop, Smartphone, Wifi, ShieldCheck, Clock, Users, History } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useServerAuth } from "@/hooks/use-server-auth";

export default function Home() {
  const { isAuthenticated } = useServerAuth();
  
  return (
    <div className="min-h-screen flex items-center justify-center bg-background relative overflow-hidden">
      {/* Background Gradient */}
      <div 
        className="absolute inset-0 opacity-15 pointer-events-none"
        style={{
          background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.2), rgba(139, 92, 246, 0.2))',
          filter: 'blur(4px)',
        }}
      />

      <div className="max-w-5xl w-full mx-auto px-6 relative z-10 py-12">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-bold mb-6 border border-primary/20">
            <ShieldCheck className="w-4 h-4" />
            <span>Biometric Local Check-in</span>
          </div>
          <h1 className="text-6xl md:text-7xl font-black tracking-tighter text-foreground mb-4">
            Attend<span className="text-primary">Sync</span>
          </h1>
          <p className="text-xl text-foreground/80 max-w-2xl mx-auto font-medium">
            Streamline event attendance with secure local networking and Face ID verification. 
            No more paper lists. No more wasted time.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-8 mb-16">
          {/* Host Card */}
          <Link href="/host">
            <motion.div 
              whileHover={{ y: -5 }}
              className="cursor-pointer h-full"
            >
              <Card className="h-full p-8 border-2 border-transparent hover:border-primary/20 transition-all bg-card/50 backdrop-blur-sm shadow-xl hover:shadow-2xl hover:shadow-primary/10 group relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                  <Laptop className="w-32 h-32 rotate-12" />
                </div>
                <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-6 text-primary group-hover:scale-110 transition-transform">
                  <Laptop className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-bold mb-3 text-foreground">Host Session</h2>
                <p className="text-foreground/70 mb-6 leading-relaxed">
                  Start the server on this PC. Setup the registration form, manage participants, and export verified records.
                </p>
                <div className="flex gap-2 relative z-20">
                  <Button className="flex-1 h-12 text-lg font-bold bg-primary text-primary-foreground hover:bg-primary/90" size="lg" onClick={(e) => { e.preventDefault(); e.stopPropagation(); window.location.href = '/host'; }}>Open Dashboard</Button>
                  <Button 
                    variant="outline" 
                    size="lg" 
                    className="h-12 w-12 p-0 bg-background hover:bg-primary/10 border-primary/30 text-primary shrink-0"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      window.open('/host', '_blank');
                    }}
                    title="Open in new window"
                  >
                    <span className="sr-only">Open in new window</span>
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-external-link"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>
                  </Button>
                </div>
              </Card>
            </motion.div>
          </Link>

          {/* Client Card */}
          <Link href="/client">
            <motion.div 
              whileHover={{ y: -5 }}
              className="cursor-pointer h-full"
            >
              <Card className="h-full p-8 border-2 border-transparent hover:border-accent/20 transition-all bg-card/50 backdrop-blur-sm shadow-xl hover:shadow-2xl hover:shadow-accent/10 group relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                  <Smartphone className="w-32 h-32 -rotate-12" />
                </div>
                <div className="w-16 h-16 rounded-2xl bg-accent/10 flex items-center justify-center mb-6 text-accent group-hover:scale-110 transition-transform">
                  <Smartphone className="w-8 h-8" />
                </div>
                <h2 className="text-2xl font-bold mb-3 text-foreground">Check-in</h2>
                <p className="text-foreground/70 mb-6 leading-relaxed">
                  Join the local session network. Register your biometric ID and mark yourself present in seconds.
                </p>
                <div className="flex gap-2 relative z-20">
                  <Button variant="outline" className="flex-1 h-12 text-lg font-bold border-accent/40 bg-background text-accent hover:bg-accent hover:text-accent-foreground" size="lg" onClick={(e) => { e.preventDefault(); e.stopPropagation(); window.location.href = '/client'; }}>
                    Join Session
                  </Button>
                  <Button 
                    variant="outline" 
                    size="lg" 
                    className="h-12 w-12 p-0 bg-background border-accent/40 hover:bg-accent/10 text-accent shrink-0"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      window.open('/client', '_blank');
                    }}
                    title="Open in new window"
                  >
                    <span className="sr-only">Open in new window</span>
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-external-link"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>
                  </Button>
                </div>
              </Card>
            </motion.div>
          </Link>
        </div>

        {/* Feature Highlights */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-muted/30 border">
            <div className="w-10 h-10 rounded-full bg-background flex items-center justify-center shadow-sm">
              <Clock className="w-5 h-5 text-primary" />
            </div>
            <div>
              <div className="font-bold text-sm">Instant Sync</div>
              <div className="text-xs text-muted-foreground">Real-time attendance tracking</div>
            </div>
          </div>
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-muted/30 border">
            <div className="w-10 h-10 rounded-full bg-background flex items-center justify-center shadow-sm">
              <Wifi className="w-5 h-5 text-primary" />
            </div>
            <div>
              <div className="font-bold text-sm">Offline First</div>
              <div className="text-xs text-muted-foreground">Works without internet access</div>
            </div>
          </div>
          <div className="flex items-center gap-4 p-4 rounded-2xl bg-muted/30 border">
            <div className="w-10 h-10 rounded-full bg-background flex items-center justify-center shadow-sm">
              <Users className="w-5 h-5 text-primary" />
            </div>
            <div>
              <div className="font-bold text-sm">Secure & Encrypted</div>
              <div className="text-xs text-muted-foreground">End-to-end biometric encryption</div>
            </div>
          </div>
        </div>

        {/* My Sessions Button - Only show when logged in */}
        {isAuthenticated && (
          <Link href="/sessions">
            <motion.div 
              whileHover={{ y: -3 }}
              className="cursor-pointer"
            >
              <Card className="p-4 border-2 border-primary/20 bg-primary/5 hover:bg-primary/10 transition-all flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center text-primary">
                    <History className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground">My Sessions</h3>
                    <p className="text-xs text-muted-foreground">View and manage your attendance sessions</p>
                  </div>
                </div>
                <Button size="sm" className="gap-1">
                  View All <Clock className="w-3 h-3" />
                </Button>
              </Card>
            </motion.div>
          </Link>
        )}
      </div>
    </div>
  );
}
