import { useState, useEffect } from "react";
import { useServerAuth } from "@/hooks/use-server-auth";
import { useServerAPI } from "@/hooks/use-server-api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Calendar, 
  Clock, 
  Users, 
  Play, 
  Plus, 
  ArrowRight,
  History,
  CheckCircle2,
  XCircle,
  Loader2,
  ChevronLeft,
  MoreVertical,
  Trash2,
  RotateCcw
} from "lucide-react";
import { format } from "date-fns";
import { useLocation } from "wouter";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { LoginModal } from "@/components/LoginModal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface Session {
  id: string;
  hostName: string;
  hostId: string;
  status: 'active' | 'paused' | 'completed';
  createdAt: number;
  stoppedAt?: number;
  formSchema: any[];
  participantCount?: number;
}

export default function SessionsPage() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, user } = useServerAuth();
  const { get: apiGet, post: apiPost, delete: apiDelete } = useServerAPI();
  
  const [sessions, setSessions] = useState<Session[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("all");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);
  const [restartDialogOpen, setRestartDialogOpen] = useState(false);
  const [sessionToRestart, setSessionToRestart] = useState<Session | null>(null);

  // Fetch sessions
  useEffect(() => {
    if (isAuthenticated && user) {
      loadSessions();
    }
  }, [isAuthenticated, user]);

  const loadSessions = async () => {
    setIsLoading(true);
    try {
      const data = await apiGet(`/api/sessions?hostId=${user?.id}`);
      // Filter out null/undefined sessions and sort by date (newest first)
      const validSessions = (Array.isArray(data) ? data : [])
        .filter((s): s is Session => s && s.id)
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setSessions(validSessions);
    } catch (err) {
      console.error("Failed to load sessions:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await apiDelete(`/api/sessions/${sessionId}`);
      setSessions(sessions.filter(s => s.id !== sessionId));
      setDeleteDialogOpen(false);
      setSessionToDelete(null);
    } catch (err) {
      console.error("Failed to delete session:", err);
    }
  };

  const handleRestartSession = async (session: Session) => {
    try {
      // Create new session based on old one
      const newSession = {
        ...session,
        id: undefined, // Let server generate new ID
        status: 'active',
        createdAt: Date.now(),
        stoppedAt: undefined,
        participantCount: 0
      };
      
      const created = await apiPost("/api/sessions", newSession);
      
      // Navigate to host page with the new session
      setLocation(`/host?session=${created.id}`);
    } catch (err) {
      console.error("Failed to restart session:", err);
    }
  };

  const handleResumeSession = (sessionId: string) => {
    setLocation(`/host?session=${sessionId}`);
  };

  const filteredSessions = sessions.filter(session => {
    if (activeTab === "all") return true;
    if (activeTab === "active") return session.status === 'active' || session.status === 'paused';
    if (activeTab === "completed") return session.status === 'completed';
    return true;
  });

  const activeSessions = sessions.filter(s => s.status === 'active' || s.status === 'paused');
  const completedSessions = sessions.filter(s => s.status === 'completed');

  if (!isAuthenticated) {
    return <LoginModal />;
  }

  return (
    <div className="min-h-screen bg-muted/30 p-4 sm:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => setLocation("/")}>
              <ChevronLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold flex items-center gap-2">
                <History className="w-6 h-6 text-primary" />
                My Sessions
              </h1>
              <p className="text-muted-foreground text-sm">
                Manage your attendance sessions
              </p>
            </div>
          </div>
          <Button onClick={() => setLocation("/host")} className="gap-2">
            <Plus className="w-4 h-4" />
            New Session
          </Button>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Sessions</p>
                  <p className="text-3xl font-bold">{sessions.length}</p>
                </div>
                <History className="w-8 h-8 text-primary/50" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Active</p>
                  <p className="text-3xl font-bold text-green-600">{activeSessions.length}</p>
                </div>
                <CheckCircle2 className="w-8 h-8 text-green-500/50" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Completed</p>
                  <p className="text-3xl font-bold text-blue-600">{completedSessions.length}</p>
                </div>
                <XCircle className="w-8 h-8 text-blue-500/50" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sessions List */}
        <Card>
          <CardHeader>
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="all">All ({sessions.length})</TabsTrigger>
                <TabsTrigger value="active">Active ({activeSessions.length})</TabsTrigger>
                <TabsTrigger value="completed">Completed ({completedSessions.length})</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
                <span className="ml-2 text-muted-foreground">Loading sessions...</span>
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Calendar className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p className="text-lg font-medium">No sessions found</p>
                <p className="text-sm">Create your first session to get started</p>
                <Button 
                  onClick={() => setLocation("/host")} 
                  className="mt-4 gap-2"
                  variant="outline"
                >
                  <Plus className="w-4 h-4" />
                  Create Session
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredSessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex items-center justify-between p-4 rounded-lg border bg-card hover:bg-accent/5 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-3 h-3 rounded-full ${
                        session.status === 'active' ? 'bg-green-500 animate-pulse' :
                        session.status === 'paused' ? 'bg-orange-500' :
                        'bg-gray-400'
                      }`} />
                      <div>
                        <h3 className="font-semibold">{session.hostName}</h3>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Calendar className="w-3 h-3" />
                          {format(session.createdAt, "MMM d, yyyy")}
                          <Clock className="w-3 h-3 ml-2" />
                          {format(session.createdAt, "h:mm a")}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Badge variant={
                        session.status === 'active' ? 'default' :
                        session.status === 'paused' ? 'secondary' :
                        'outline'
                      }>
                        {session.status === 'active' ? 'Active' :
                         session.status === 'paused' ? 'Paused' :
                         'Completed'}
                      </Badge>
                      
                      <div className="flex items-center gap-1 text-sm text-muted-foreground">
                        <Users className="w-3 h-3" />
                        {session.participantCount || 0}
                      </div>

                      {(session.status === 'active' || session.status === 'paused') ? (
                        <Button 
                          size="sm" 
                          onClick={() => handleResumeSession(session.id)}
                          className="gap-1"
                        >
                          <Play className="w-3 h-3" />
                          Resume
                        </Button>
                      ) : (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreVertical className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem 
                              onClick={() => {
                                setSessionToRestart(session);
                                setRestartDialogOpen(true);
                              }}
                              className="gap-2"
                            >
                              <RotateCcw className="w-4 h-4" />
                              Restart Session
                            </DropdownMenuItem>
                            <DropdownMenuItem 
                              onClick={() => {
                                setSessionToDelete(session.id);
                                setDeleteDialogOpen(true);
                              }}
                              className="gap-2 text-destructive"
                            >
                              <Trash2 className="w-4 h-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Session?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this session and all its attendance data. 
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSessionToDelete(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => sessionToDelete && handleDeleteSession(sessionToDelete)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Restart Confirmation Dialog */}
      <AlertDialog open={restartDialogOpen} onOpenChange={setRestartDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restart Session?</AlertDialogTitle>
            <AlertDialogDescription>
              This will create a new active session with the same settings as "{sessionToRestart?.hostName}". 
              You will be taken to the host dashboard.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSessionToRestart(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => sessionToRestart && handleRestartSession(sessionToRestart)}
            >
              Restart
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
