/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  PlusCircle, 
  ListTodo, 
  MessageSquare, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  ChevronRight,
  Send,
  User,
  ShieldCheck,
  LogOut,
  Loader2,
  Sparkles,
  Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { analyzeComplaint, draftResponse, suggestSolution } from './services/geminiService';
import { Auth } from './components/Auth';

type Status = 'Pending' | 'In Progress' | 'Resolved' | 'Rejected';
type Priority = 'Low' | 'Medium' | 'High' | 'Urgent';

interface Complaint {
  id: number;
  user_email: string;
  title: string;
  description: string;
  category: string;
  priority: Priority;
  status: Status;
  created_at: string;
  updated_at: string;
}

interface Message {
  id: number;
  complaint_id: number;
  sender: string;
  content: string;
  created_at: string;
}

interface User {
  email: string;
  role: string;
  token: string;
}

export default function App() {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('resolveit_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [view, setView] = useState<'dashboard' | 'submit' | 'list' | 'detail'>('dashboard');
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [selectedComplaint, setSelectedComplaint] = useState<(Complaint & { messages: Message[] }) | null>(null);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({ total: 0, pending: 0, in_progress: 0, resolved: 0, urgent: 0 });
  const [filterPriority, setFilterPriority] = useState<Priority | 'All'>('All');

  useEffect(() => {
    if (user) {
      localStorage.setItem('resolveit_user', JSON.stringify(user));
      fetchComplaints();
      if (user.role === 'admin') fetchStats();
    } else {
      localStorage.removeItem('resolveit_user');
    }
  }, [user]);

  const fetchComplaints = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/complaints`, {
        headers: { 'Authorization': `Bearer ${user.token}` }
      });
      const data = await res.json();
      if (res.status === 401 || res.status === 403) {
        setUser(null);
        return;
      }
      setComplaints(data);
    } catch (error) {
      console.error("Failed to fetch complaints", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    if (!user || user.role !== 'admin') return;
    try {
      const res = await fetch('/api/stats', {
        headers: { 'Authorization': `Bearer ${user.token}` }
      });
      const data = await res.json();
      setStats(data);
    } catch (error) {
      console.error("Failed to fetch stats", error);
    }
  };

  const fetchComplaintDetail = async (id: number) => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/complaints/${id}`, {
        headers: { 'Authorization': `Bearer ${user.token}` }
      });
      const data = await res.json();
      setSelectedComplaint(data);
      setView('detail');
    } catch (error) {
      console.error("Failed to fetch detail", error);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (id: number, status: Status) => {
    if (!user) return;
    try {
      await fetch(`/api/complaints/${id}`, {
        method: 'PATCH',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({ status })
      });
      fetchComplaints();
      if (selectedComplaint?.id === id) {
        fetchComplaintDetail(id);
      }
    } catch (error) {
      console.error("Failed to update status", error);
    }
  };

  const handleSendMessage = async (complaintId: number, content: string) => {
    if (!user) return;
    try {
      await fetch(`/api/complaints/${complaintId}/messages`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({ content })
      });
      fetchComplaintDetail(complaintId);
    } catch (error) {
      console.error("Failed to send message", error);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setView('dashboard');
  };

  if (!user) {
    return <Auth onAuth={setUser} />;
  }

  const isAdmin = user.role === 'admin';

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans">
      {/* Sidebar */}
      <aside className="fixed left-0 top-0 h-full w-64 bg-white border-r border-gray-200 z-50">
        <div className="p-6">
          <div className="flex items-center gap-2 mb-8">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white">
              <ShieldCheck size={20} />
            </div>
            <h1 className="text-xl font-bold tracking-tight">ResolveIt</h1>
          </div>

          <nav className="space-y-1">
            <NavItem 
              icon={<LayoutDashboard size={18} />} 
              label="Dashboard" 
              active={view === 'dashboard'} 
              onClick={() => setView('dashboard')} 
            />
            {!isAdmin && (
              <NavItem 
                icon={<PlusCircle size={18} />} 
                label="New Complaint" 
                active={view === 'submit'} 
                onClick={() => setView('submit')} 
              />
            )}
            <NavItem 
              icon={<ListTodo size={18} />} 
              label={isAdmin ? "All Complaints" : "My Complaints"} 
              active={view === 'list'} 
              onClick={() => setView('list')} 
            />
          </nav>
        </div>

        <div className="absolute bottom-0 left-0 w-full p-6 border-t border-gray-200">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
              <User size={20} className="text-gray-600" />
            </div>
            <div className="overflow-hidden">
              <p className="text-sm font-medium truncate">{user.email}</p>
              <p className="text-xs text-gray-500">{isAdmin ? 'Administrator' : 'User'}</p>
            </div>
          </div>
          <button 
            onClick={handleLogout}
            className="w-full py-2 px-4 text-xs font-medium text-rose-600 bg-rose-50 rounded-lg hover:bg-rose-100 transition-colors flex items-center justify-center gap-2"
          >
            <LogOut size={14} /> Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="pl-64 min-h-screen">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-8 sticky top-0 z-40">
          <h2 className="text-lg font-semibold capitalize">{view.replace('-', ' ')}</h2>
          <div className="flex items-center gap-4">
            <div className="text-sm text-gray-500">
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </div>
          </div>
        </header>

        <div className="p-8 max-w-6xl mx-auto">
          <AnimatePresence mode="wait">
            {view === 'dashboard' && (
              <motion.div 
                key="dashboard"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="space-y-8"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
                  <StatCard label="Total Complaints" value={stats.total} icon={<ListTodo className="text-blue-600" />} />
                  <StatCard label="Pending" value={stats.pending || 0} icon={<Clock className="text-amber-600" />} />
                  <StatCard label="In Progress" value={stats.in_progress || 0} icon={<AlertCircle className="text-indigo-600" />} />
                  <StatCard label="Resolved" value={stats.resolved || 0} icon={<CheckCircle2 className="text-emerald-600" />} />
                  <StatCard label="Urgent Issues" value={stats.urgent || 0} icon={<AlertCircle className="text-rose-600" />} />
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                  <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                    <h3 className="font-semibold">Recent Activity</h3>
                    <button onClick={() => setView('list')} className="text-sm text-indigo-600 font-medium hover:underline">View All</button>
                  </div>
                  <div className="divide-y divide-gray-100">
                    {complaints.slice(0, 5).map((c) => (
                      <ComplaintRow key={c.id} complaint={c} onClick={() => fetchComplaintDetail(c.id)} />
                    ))}
                    {complaints.length === 0 && (
                      <div className="p-12 text-center text-gray-500">No complaints found.</div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {view === 'submit' && (
              <motion.div 
                key="submit"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="max-w-2xl mx-auto"
              >
                <ComplaintForm 
                  token={user.token}
                  onSuccess={() => {
                    fetchComplaints();
                    fetchStats();
                    setView('list');
                  }} 
                />
              </motion.div>
            )}

            {view === 'list' && (
              <motion.div 
                key="list"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="space-y-6"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xl font-bold">All Complaints</h3>
                  <div className="flex gap-2">
                    <select 
                      value={filterPriority}
                      onChange={(e) => setFilterPriority(e.target.value as any)}
                      className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="All">All Priorities</option>
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                  <div className="divide-y divide-gray-100">
                    {complaints
                      .filter(c => filterPriority === 'All' || c.priority === filterPriority)
                      .map((c) => (
                        <ComplaintRow key={c.id} complaint={c} onClick={() => fetchComplaintDetail(c.id)} />
                      ))
                    }
                    {complaints.length === 0 && (
                      <div className="p-12 text-center text-gray-500">No complaints found.</div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {view === 'detail' && selectedComplaint && (
              <motion.div 
                key="detail"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="grid grid-cols-1 lg:grid-cols-3 gap-8"
              >
                <div className="lg:col-span-2 space-y-6">
                  <div className="bg-white rounded-2xl border border-gray-200 p-8">
                    <div className="flex items-start justify-between mb-6">
                      <div>
                        <div className="flex items-center gap-3 mb-2">
                          <StatusBadge status={selectedComplaint.status} />
                          <PriorityBadge priority={selectedComplaint.priority} />
                          <span className="text-xs text-gray-400 font-mono">#{selectedComplaint.id}</span>
                        </div>
                        <h1 className="text-2xl font-bold">{selectedComplaint.title}</h1>
                        <p className="text-sm text-gray-500 mt-1">Submitted by {selectedComplaint.user_email} • {new Date(selectedComplaint.created_at).toLocaleString()}</p>
                      </div>
                    </div>
                    <div className="prose prose-indigo max-w-none">
                      <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">{selectedComplaint.description}</p>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 flex flex-col h-[500px]">
                    <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                      <h3 className="font-semibold flex items-center gap-2">
                        <MessageSquare size={18} className="text-indigo-600" />
                        Communication History
                      </h3>
                    </div>
                    <div className="flex-1 overflow-y-auto p-6 space-y-4">
                      {selectedComplaint.messages.map((m) => (
                        <div key={m.id} className={`flex ${m.sender === 'Admin' ? 'justify-start' : 'justify-end'}`}>
                          <div className={`max-w-[80%] rounded-2xl p-4 ${
                            m.sender === 'Admin' 
                              ? 'bg-gray-100 text-gray-800 rounded-tl-none' 
                              : 'bg-indigo-600 text-white rounded-tr-none'
                          }`}>
                            <p className="text-xs font-bold mb-1 opacity-70">{m.sender}</p>
                            <p className="text-sm">{m.content}</p>
                            <p className="text-[10px] mt-2 opacity-50">{new Date(m.created_at).toLocaleTimeString()}</p>
                          </div>
                        </div>
                      ))}
                      {selectedComplaint.messages.length === 0 && (
                        <div className="h-full flex flex-col items-center justify-center text-gray-400">
                          <MessageSquare size={48} className="mb-2 opacity-20" />
                          <p>No messages yet.</p>
                        </div>
                      )}
                    </div>
                    <div className="p-4 border-t border-gray-200">
                      <ChatInput onSend={(text) => handleSendMessage(selectedComplaint.id, text)} />
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  {isAdmin && (
                    <div className="bg-white rounded-2xl border border-gray-200 p-6">
                      <h3 className="font-semibold mb-4">Admin Actions</h3>
                      <div className="space-y-3">
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Update Status</p>
                        <div className="grid grid-cols-2 gap-2">
                          {(['Pending', 'In Progress', 'Resolved', 'Rejected'] as Status[]).map((s) => (
                            <button
                              key={s}
                              onClick={() => handleUpdateStatus(selectedComplaint.id, s)}
                              className={`px-3 py-2 text-xs font-medium rounded-lg border transition-all ${
                                selectedComplaint.status === s 
                                  ? 'bg-indigo-600 text-white border-indigo-600' 
                                  : 'bg-white text-gray-600 border-gray-200 hover:border-indigo-300'
                              }`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                      
                      <div className="mt-8">
                        <AISuggestedSolution complaint={selectedComplaint} />
                      </div>
                      
                      <div className="mt-8">
                        <AIDrafting 
                          complaint={selectedComplaint} 
                          onApply={(text) => handleSendMessage(selectedComplaint.id, text)} 
                        />
                      </div>
                    </div>
                  )}

                  <div className="bg-white rounded-2xl border border-gray-200 p-6">
                    <h3 className="font-semibold mb-4">Details</h3>
                    <div className="space-y-4">
                      <DetailItem label="Category" value={selectedComplaint.category} />
                      <DetailItem label="Priority" value={selectedComplaint.priority} />
                      <DetailItem label="Last Updated" value={new Date(selectedComplaint.updated_at).toLocaleString()} />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

function NavItem({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active?: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
        active 
          ? 'bg-indigo-50 text-indigo-600' 
          : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function StatCard({ label, value, icon }: { label: string, value: number, icon: React.ReactNode }) {
  return (
    <div className="bg-white p-6 rounded-2xl border border-gray-200">
      <div className="flex items-center justify-between mb-4">
        <div className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center">
          {icon}
        </div>
      </div>
      <p className="text-sm text-gray-500 font-medium">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
    </div>
  );
}

function RowSolution({ complaint }: { complaint: Complaint }) {
  const [solution, setSolution] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchSolution = async () => {
      setLoading(true);
      try {
        const text = await suggestSolution(complaint.title, complaint.description);
        setSolution(text || '');
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchSolution();
  }, [complaint.id]);

  if (loading) return <div className="text-xs text-emerald-500 animate-pulse mt-2 flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> AI drafting solution...</div>;
  if (!solution) return null;

  return (
    <div className="mt-3 p-3 bg-emerald-50 rounded-xl border border-emerald-100 shadow-sm">
      <p className="text-sm text-emerald-800 leading-relaxed">
        <span className="font-bold flex items-center gap-1.5 mb-1 text-[10px] uppercase tracking-widest text-emerald-600">
          <Sparkles size={12} /> AI Quick Fix
        </span>
        {solution}
      </p>
    </div>
  );
}

function ComplaintRow({ complaint, onClick }: { complaint: Complaint, onClick: () => void | Promise<void>, key?: React.Key }) {
  return (
    <div 
      onClick={onClick}
      className="group p-4 hover:bg-gray-50 cursor-pointer transition-colors flex items-start justify-between"
    >
      <div className="flex items-start gap-4 flex-1">
        <div className={`w-2 h-2 rounded-full mt-2 shrink-0 ${
          complaint.priority === 'Urgent' && complaint.status !== 'Resolved' ? 'animate-pulse ring-4 ring-rose-100 bg-rose-500' :
          complaint.status === 'Resolved' ? 'bg-emerald-500' :
          complaint.status === 'In Progress' ? 'bg-indigo-500' :
          complaint.status === 'Rejected' ? 'bg-rose-500' : 'bg-amber-500'
        }`} />
        <div className="flex-1 min-w-0">
          <h4 className="font-medium group-hover:text-indigo-600 transition-colors truncate">{complaint.title}</h4>
          <p className="text-xs text-gray-500 mt-0.5">#{complaint.id} • {complaint.category} • {new Date(complaint.created_at).toLocaleDateString()}</p>
          <RowSolution complaint={complaint} />
        </div>
      </div>
      <div className="flex items-center gap-4 ml-4 shrink-0">
        <PriorityBadge priority={complaint.priority} />
        <ChevronRight size={16} className="text-gray-300 group-hover:text-gray-500" />
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: Status }) {
  const colors = {
    'Pending': 'bg-amber-50 text-amber-700 border-amber-200',
    'In Progress': 'bg-indigo-50 text-indigo-700 border-indigo-200',
    'Resolved': 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'Rejected': 'bg-rose-50 text-rose-700 border-rose-200'
  };
  return (
    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${colors[status]}`}>
      {status}
    </span>
  );
}

function PriorityBadge({ priority }: { priority: Priority }) {
  const colors = {
    'Low': 'bg-gray-100 text-gray-600',
    'Medium': 'bg-blue-100 text-blue-600',
    'High': 'bg-orange-100 text-orange-600',
    'Urgent': 'bg-rose-100 text-rose-600'
  };
  return (
    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${colors[priority]}`}>
      {priority}
    </span>
  );
}

function DetailItem({ label, value }: { label: string, value: string }) {
  return (
    <div>
      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{label}</p>
      <p className="text-sm font-medium text-gray-900 mt-0.5">{value}</p>
    </div>
  );
}

function ComplaintForm({ token, onSuccess }: { token: string, onSuccess: () => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<{ category: string, priority: string, summary: string } | null>(null);

  const handleAnalyze = async () => {
    if (!description) return;
    setAnalyzing(true);
    try {
      const result = await analyzeComplaint(description);
      setAnalysis(result);
    } catch (error) {
      console.error(error);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalCategory = analysis?.category || 'Other';
    const finalPriority = (analysis?.priority as Priority) || 'Medium';

    try {
      await fetch('/api/complaints', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          title,
          description,
          category: finalCategory,
          priority: finalPriority
        })
      });
      onSuccess();
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-8 shadow-sm">
      <h2 className="text-2xl font-bold mb-6">Submit a Complaint</h2>
      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="block text-sm font-semibold mb-2">Subject</label>
          <input 
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Briefly describe the issue"
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold mb-2">Detailed Description</label>
          <textarea 
            required
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={handleAnalyze}
            placeholder="Please provide as much detail as possible..."
            className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all resize-none"
          />
        </div>

        {analyzing && (
          <div className="flex items-center gap-2 text-indigo-600 text-sm font-medium">
            <Loader2 className="animate-spin" size={16} />
            AI is analyzing your complaint...
          </div>
        )}

        {analysis && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-4 bg-indigo-50 rounded-xl border border-indigo-100"
          >
            <div className="flex items-center gap-2 text-indigo-700 font-bold text-xs uppercase tracking-wider mb-2">
              <Sparkles size={14} /> AI Suggestions
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[10px] text-indigo-400 font-bold uppercase">Category</p>
                <p className="text-sm font-medium text-indigo-900">{analysis.category}</p>
              </div>
              <div>
                <p className="text-[10px] text-indigo-400 font-bold uppercase">Priority</p>
                <p className="text-sm font-medium text-indigo-900">{analysis.priority}</p>
              </div>
            </div>
            <p className="text-xs text-indigo-600 mt-3 italic">"{analysis.summary}"</p>
          </motion.div>
        )}

        <button 
          type="submit"
          className="w-full py-4 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
        >
          Submit Complaint
        </button>
      </form>
    </div>
  );
}

function ChatInput({ onSend }: { onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  const handleSend = () => {
    if (!text.trim()) return;
    onSend(text);
    setText('');
  };
  return (
    <div className="flex gap-2">
      <input 
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyPress={(e) => e.key === 'Enter' && handleSend()}
        placeholder="Type your message..."
        className="flex-1 px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none"
      />
      <button 
        onClick={handleSend}
        className="p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-all"
      >
        <Send size={20} />
      </button>
    </div>
  );
}

function AISuggestedSolution({ complaint }: { complaint: Complaint }) {
  const [solution, setSolution] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchSolution = async () => {
      setLoading(true);
      try {
        const text = await suggestSolution(complaint.title, complaint.description);
        setSolution(text || '');
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchSolution();
  }, [complaint.id]);

  return (
    <div className="p-6 bg-emerald-50 rounded-2xl border border-emerald-100 shadow-sm">
      <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-4">
        <Sparkles size={16} className="text-emerald-500" />
        AI Suggested Resolution
      </div>
      
      {loading ? (
        <div className="flex items-center gap-2 text-emerald-600 text-sm animate-pulse">
          <Loader2 className="animate-spin" size={14} />
          AI is thinking of a solution...
        </div>
      ) : solution ? (
        <div className="text-sm text-emerald-900 leading-relaxed">
          {solution}
        </div>
      ) : (
        <p className="text-xs text-emerald-500 italic">Could not generate a solution at this time.</p>
      )}
    </div>
  );
}

function AIDrafting({ complaint, onApply }: { complaint: Complaint & { messages: Message[] }, onApply: (text: string) => void }) {
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);

  const handleDraft = async () => {
    setLoading(true);
    try {
      const text = await draftResponse(complaint.title, complaint.description, complaint.messages);
      setDraft(text || '');
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
          <Sparkles size={14} className="text-indigo-600" />
          AI Response Draft
        </h4>
        <button 
          onClick={handleDraft}
          disabled={loading}
          className="text-[10px] font-bold text-indigo-600 hover:underline disabled:opacity-50"
        >
          {loading ? 'Generating...' : 'Generate Draft'}
        </button>
      </div>
      
      {draft ? (
        <div className="space-y-3">
          <div className="p-3 bg-white rounded-lg border border-gray-100 text-xs text-gray-700 leading-relaxed max-h-32 overflow-y-auto">
            {draft}
          </div>
          <button 
            onClick={() => { onApply(draft); setDraft(''); }}
            className="w-full py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700"
          >
            Apply Draft
          </button>
        </div>
      ) : (
        <p className="text-[10px] text-gray-400 italic">Click generate to get an AI-powered response draft based on the complaint details.</p>
      )}
    </div>
  );
}
