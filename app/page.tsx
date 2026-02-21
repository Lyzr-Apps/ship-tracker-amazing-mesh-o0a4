'use client'

import React, { useState, useEffect } from 'react'
import { callAIAgent, AIAgentResponse } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Spinner } from '@/components/ui/spinner'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FiHome, FiClipboard, FiUsers, FiFileText, FiPlus, FiCheckSquare, FiClock, FiAlertCircle, FiTrendingUp, FiDownload, FiExternalLink, FiPackage, FiArrowRight, FiCalendar, FiUser, FiActivity } from 'react-icons/fi'

// --- Agent IDs ---
const TASK_LOGGING_AGENT = '6999ee35fb33449221e80715'
const PEER_TASK_AGENT = '6999ee35cc3835ec2882f1cb'
const REPORT_GENERATOR_AGENT = '6999ee35324628f3ee067121'

// --- TypeScript Interfaces ---
interface LoggedTask {
  task_id: string
  task_type: string
  item: string
  quantity: string
  location: string
  start_time: string
  end_time: string
  duration_minutes: string
  confirmation_message: string
  logged_at: string
}

interface PeerTask {
  task_id: string
  description: string
  requester: string
  priority: string
  deadline: string
  task_status: string
  completion_timestamp: string
  created_at: string
}

interface GeneratedReport {
  report_id: string
  report_type: string
  date_range_start: string
  date_range_end: string
  total_tasks_logged: string
  total_hours_worked: string
  tasks_by_type: string
  peer_tasks_total: string
  peer_tasks_completed: string
  completion_rate: string
  report_summary: string
  doc_link: string
  generated_at: string
  artifact_files?: Array<{ file_url: string; name: string; format_type: string }>
}

type ScreenType = 'dashboard' | 'taskLogger' | 'peerTasks' | 'reports'

// --- Safe JSON Parse ---
function safeParseResult(result: AIAgentResponse) {
  if (!result?.success) return null
  let data = result?.response?.result
  if (typeof data === 'string') {
    try { data = JSON.parse(data) } catch { /* keep as string */ }
  }
  return data
}

// --- Markdown Renderer ---
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

// --- Error Boundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Glass Card ---
function GlassCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('backdrop-blur-[16px] bg-white/75 border border-white/[0.18] rounded-[0.875rem] shadow-md', className)}>
      {children}
    </div>
  )
}

// --- Stat Card ---
function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string | number; color: string }) {
  return (
    <GlassCard className="p-5 flex items-center gap-4 transition-all duration-300 hover:shadow-lg">
      <div className={cn('w-12 h-12 rounded-[0.875rem] flex items-center justify-center text-white', color)}>
        {icon}
      </div>
      <div>
        <p className="text-2xl font-semibold tracking-[-0.01em] leading-[1.55] text-foreground">{value}</p>
        <p className="text-xs font-medium text-muted-foreground tracking-[-0.01em]">{label}</p>
      </div>
    </GlassCard>
  )
}

// --- Sidebar Nav Item ---
function NavItem({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full flex items-center gap-3 px-4 py-3 rounded-[0.875rem] text-sm font-medium tracking-[-0.01em] transition-all duration-200 text-left',
        active
          ? 'bg-primary text-primary-foreground shadow-md'
          : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  )
}

// --- Status Badge ---
function StatusBadge({ status }: { status: string }) {
  const s = (status ?? '').toLowerCase()
  if (s === 'completed' || s === 'complete') {
    return <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-100">Completed</Badge>
  }
  if (s === 'in_progress' || s === 'in-progress' || s === 'in progress') {
    return <Badge className="bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-100">In Progress</Badge>
  }
  return <Badge className="bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-100">Pending</Badge>
}

// --- Priority Badge ---
function PriorityBadge({ priority }: { priority: string }) {
  const p = (priority ?? '').toLowerCase()
  if (p === 'high') return <Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100">High</Badge>
  if (p === 'medium') return <Badge className="bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-100">Medium</Badge>
  return <Badge className="bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-100">Low</Badge>
}

// --- Inline Message ---
function InlineMessage({ type, message }: { type: 'success' | 'error' | ''; message: string }) {
  if (!message) return null
  return (
    <div className={cn(
      'px-4 py-3 rounded-[0.875rem] text-sm font-medium tracking-[-0.01em] mt-3',
      type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
    )}>
      {message}
    </div>
  )
}

// --- Sample Data ---
const SAMPLE_LOGGED_TASKS: LoggedTask[] = [
  { task_id: 'TSK-001', task_type: 'packing', item: 'Electronics Bundle A', quantity: '24', location: 'Zone A', start_time: '2026-02-21T08:00', end_time: '2026-02-21T09:30', duration_minutes: '90', confirmation_message: 'Task logged successfully', logged_at: '2026-02-21T09:30:00Z' },
  { task_id: 'TSK-002', task_type: 'counting', item: 'Warehouse Inventory B', quantity: '150', location: 'Warehouse', start_time: '2026-02-21T09:45', end_time: '2026-02-21T11:00', duration_minutes: '75', confirmation_message: 'Task logged successfully', logged_at: '2026-02-21T11:00:00Z' },
  { task_id: 'TSK-003', task_type: 'loading', item: 'Pallets - Shipment #4422', quantity: '12', location: 'Dock', start_time: '2026-02-21T11:15', end_time: '2026-02-21T12:45', duration_minutes: '90', confirmation_message: 'Task logged successfully', logged_at: '2026-02-21T12:45:00Z' },
  { task_id: 'TSK-004', task_type: 'sorting', item: 'Returns Batch 12', quantity: '48', location: 'Zone B', start_time: '2026-02-21T13:30', end_time: '2026-02-21T14:15', duration_minutes: '45', confirmation_message: 'Task logged successfully', logged_at: '2026-02-21T14:15:00Z' },
  { task_id: 'TSK-005', task_type: 'packing', item: 'Gift Sets Holiday', quantity: '36', location: 'Zone C', start_time: '2026-02-21T14:30', end_time: '2026-02-21T16:00', duration_minutes: '90', confirmation_message: 'Task logged successfully', logged_at: '2026-02-21T16:00:00Z' },
]

const SAMPLE_PEER_TASKS: PeerTask[] = [
  { task_id: 'PTK-001', description: 'Verify counts on aisle 3 shipment containers', requester: 'Sarah M.', priority: 'high', deadline: '2026-02-22', task_status: 'pending', completion_timestamp: '', created_at: '2026-02-21T08:00:00Z' },
  { task_id: 'PTK-002', description: 'Restack pallets in Zone B cold storage', requester: 'James R.', priority: 'medium', deadline: '2026-02-23', task_status: 'in_progress', completion_timestamp: '', created_at: '2026-02-21T09:00:00Z' },
  { task_id: 'PTK-003', description: 'Label fragile items for export shipment', requester: 'Priya K.', priority: 'high', deadline: '2026-02-21', task_status: 'completed', completion_timestamp: '2026-02-21T15:00:00Z', created_at: '2026-02-20T14:00:00Z' },
  { task_id: 'PTK-004', description: 'Scan and log damaged goods from Dock 2', requester: 'Alex T.', priority: 'low', deadline: '2026-02-25', task_status: 'pending', completion_timestamp: '', created_at: '2026-02-21T10:00:00Z' },
  { task_id: 'PTK-005', description: 'Move overflow stock to secondary warehouse', requester: 'Sarah M.', priority: 'medium', deadline: '2026-02-24', task_status: 'in_progress', completion_timestamp: '', created_at: '2026-02-21T11:00:00Z' },
]

// --- Dashboard Screen ---
function DashboardScreen({ loggedTasks, peerTasks }: { loggedTasks: LoggedTask[]; peerTasks: PeerTask[] }) {
  const totalTasks = loggedTasks.length
  const totalMinutes = loggedTasks.reduce((sum, t) => sum + (parseFloat(t.duration_minutes) || 0), 0)
  const totalHours = (totalMinutes / 60).toFixed(1)
  const pendingPeer = peerTasks.filter(t => (t.task_status ?? '').toLowerCase() === 'pending').length
  const completedPeer = peerTasks.filter(t => (t.task_status ?? '').toLowerCase() === 'completed').length
  const completionRate = peerTasks.length > 0 ? Math.round((completedPeer / peerTasks.length) * 100) : 0

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-[-0.01em] leading-[1.55] text-foreground">Dashboard</h2>
        <p className="text-sm text-muted-foreground tracking-[-0.01em]">Real-time overview of today's work and peer-task status</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={<FiCheckSquare className="w-5 h-5" />} label="Tasks Logged" value={totalTasks} color="bg-[hsl(142,76%,26%)]" />
        <StatCard icon={<FiClock className="w-5 h-5" />} label="Hours Worked" value={totalHours} color="bg-[hsl(160,60%,30%)]" />
        <StatCard icon={<FiAlertCircle className="w-5 h-5" />} label="Peer Tasks Pending" value={pendingPeer} color="bg-[hsl(100,50%,40%)]" />
        <StatCard icon={<FiTrendingUp className="w-5 h-5" />} label="Completion Rate" value={`${completionRate}%`} color="bg-[hsl(180,55%,35%)]" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Task Log */}
        <GlassCard className="p-0 overflow-hidden">
          <div className="px-5 py-4 border-b border-border/50">
            <h3 className="text-sm font-semibold tracking-[-0.01em] text-foreground flex items-center gap-2">
              <FiClipboard className="w-4 h-4 text-primary" />
              Recent Task Log
            </h3>
          </div>
          <ScrollArea className="h-[320px]">
            {loggedTasks.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-sm">No tasks logged yet. Go to Task Logger to start.</div>
            ) : (
              <div className="divide-y divide-border/30">
                {loggedTasks.map((task, idx) => (
                  <div key={task.task_id || idx} className="px-5 py-3 flex items-center gap-4 hover:bg-secondary/30 transition-colors duration-200">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <FiPackage className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate tracking-[-0.01em]">{task.item || 'Unknown Item'}</p>
                      <p className="text-xs text-muted-foreground capitalize">{task.task_type} - {task.location}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-medium tracking-[-0.01em]">{task.duration_minutes}m</p>
                      <p className="text-xs text-muted-foreground">{task.quantity} units</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </GlassCard>

        {/* Peer Task Status */}
        <GlassCard className="p-0 overflow-hidden">
          <div className="px-5 py-4 border-b border-border/50">
            <h3 className="text-sm font-semibold tracking-[-0.01em] text-foreground flex items-center gap-2">
              <FiUsers className="w-4 h-4 text-primary" />
              Peer Task Status
            </h3>
          </div>
          <ScrollArea className="h-[320px]">
            {peerTasks.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-sm">No peer tasks yet. Go to Peer Tasks to create some.</div>
            ) : (
              <div className="divide-y divide-border/30">
                {peerTasks.map((task, idx) => (
                  <div key={task.task_id || idx} className="px-5 py-3 flex items-center gap-4 hover:bg-secondary/30 transition-colors duration-200">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate tracking-[-0.01em]">{task.description}</p>
                      <p className="text-xs text-muted-foreground">From: {task.requester} - Due: {task.deadline}</p>
                    </div>
                    <div className="flex-shrink-0 flex items-center gap-2">
                      <PriorityBadge priority={task.priority} />
                      <StatusBadge status={task.task_status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </GlassCard>
      </div>
    </div>
  )
}

// --- Task Logger Screen ---
function TaskLoggerScreen({
  loggedTasks,
  setLoggedTasks,
  activeAgentId,
  setActiveAgentId,
}: {
  loggedTasks: LoggedTask[]
  setLoggedTasks: React.Dispatch<React.SetStateAction<LoggedTask[]>>
  activeAgentId: string | null
  setActiveAgentId: React.Dispatch<React.SetStateAction<string | null>>
}) {
  const [taskForm, setTaskForm] = useState({
    taskType: '',
    item: '',
    quantity: '',
    location: '',
    startTime: '',
    endTime: '',
  })
  const [isLoggingTask, setIsLoggingTask] = useState(false)
  const [taskLogMessage, setTaskLogMessage] = useState('')
  const [taskLogMessageType, setTaskLogMessageType] = useState<'success' | 'error' | ''>('')

  const handleLogTask = async () => {
    if (!taskForm.taskType || !taskForm.item || !taskForm.quantity || !taskForm.location || !taskForm.startTime || !taskForm.endTime) {
      setTaskLogMessage('Please fill in all fields before logging.')
      setTaskLogMessageType('error')
      return
    }
    if (new Date(taskForm.endTime) <= new Date(taskForm.startTime)) {
      setTaskLogMessage('End time must be after start time.')
      setTaskLogMessageType('error')
      return
    }

    setIsLoggingTask(true)
    setTaskLogMessage('')
    setActiveAgentId(TASK_LOGGING_AGENT)

    try {
      const message = `Log a new shipping task: Task Type: ${taskForm.taskType}, Item: ${taskForm.item}, Quantity: ${taskForm.quantity}, Location: ${taskForm.location}, Start Time: ${taskForm.startTime}, End Time: ${taskForm.endTime}`
      const result = await callAIAgent(message, TASK_LOGGING_AGENT)
      const data = safeParseResult(result)

      if (data && result?.success) {
        const startMs = new Date(taskForm.startTime).getTime()
        const endMs = new Date(taskForm.endTime).getTime()
        const diffMin = Math.round((endMs - startMs) / 60000)

        const newTask: LoggedTask = {
          task_id: data?.task_id ?? `TSK-${Date.now().toString(36).toUpperCase()}`,
          task_type: data?.task_type ?? taskForm.taskType,
          item: data?.item ?? taskForm.item,
          quantity: data?.quantity ?? taskForm.quantity,
          location: data?.location ?? taskForm.location,
          start_time: data?.start_time ?? taskForm.startTime,
          end_time: data?.end_time ?? taskForm.endTime,
          duration_minutes: data?.duration_minutes ?? String(diffMin),
          confirmation_message: data?.confirmation_message ?? 'Task logged successfully',
          logged_at: new Date().toISOString(),
        }
        setLoggedTasks(prev => [newTask, ...prev])
        setTaskLogMessage(data?.confirmation_message ?? 'Task logged successfully!')
        setTaskLogMessageType('success')
        setTaskForm({ taskType: '', item: '', quantity: '', location: '', startTime: '', endTime: '' })
      } else {
        setTaskLogMessage(result?.error ?? 'Failed to log task. Please try again.')
        setTaskLogMessageType('error')
      }
    } catch (err) {
      setTaskLogMessage('An unexpected error occurred.')
      setTaskLogMessageType('error')
    } finally {
      setIsLoggingTask(false)
      setActiveAgentId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-[-0.01em] leading-[1.55] text-foreground">Task Logger</h2>
        <p className="text-sm text-muted-foreground tracking-[-0.01em]">Log physical shipping tasks with time tracking</p>
      </div>

      <GlassCard className="p-6">
        <h3 className="text-sm font-semibold tracking-[-0.01em] text-foreground mb-4 flex items-center gap-2">
          <FiPlus className="w-4 h-4 text-primary" />
          New Task Entry
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="taskType" className="text-xs font-medium text-muted-foreground">Task Type *</Label>
            <Select value={taskForm.taskType} onValueChange={(v) => setTaskForm(prev => ({ ...prev, taskType: v }))}>
              <SelectTrigger id="taskType" className="bg-white/60">
                <SelectValue placeholder="Select task type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="packing">Packing</SelectItem>
                <SelectItem value="counting">Counting</SelectItem>
                <SelectItem value="loading">Loading</SelectItem>
                <SelectItem value="sorting">Sorting</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="item" className="text-xs font-medium text-muted-foreground">Item / Product *</Label>
            <Input id="item" placeholder="e.g. Electronics Bundle A" value={taskForm.item} onChange={(e) => setTaskForm(prev => ({ ...prev, item: e.target.value }))} className="bg-white/60" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quantity" className="text-xs font-medium text-muted-foreground">Quantity *</Label>
            <Input id="quantity" type="number" placeholder="e.g. 24" value={taskForm.quantity} onChange={(e) => setTaskForm(prev => ({ ...prev, quantity: e.target.value }))} className="bg-white/60" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="location" className="text-xs font-medium text-muted-foreground">Location / Zone *</Label>
            <Select value={taskForm.location} onValueChange={(v) => setTaskForm(prev => ({ ...prev, location: v }))}>
              <SelectTrigger id="location" className="bg-white/60">
                <SelectValue placeholder="Select location" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Zone A">Zone A</SelectItem>
                <SelectItem value="Zone B">Zone B</SelectItem>
                <SelectItem value="Zone C">Zone C</SelectItem>
                <SelectItem value="Dock">Dock</SelectItem>
                <SelectItem value="Warehouse">Warehouse</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="startTime" className="text-xs font-medium text-muted-foreground">Start Time *</Label>
            <Input id="startTime" type="datetime-local" value={taskForm.startTime} onChange={(e) => setTaskForm(prev => ({ ...prev, startTime: e.target.value }))} className="bg-white/60" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="endTime" className="text-xs font-medium text-muted-foreground">End Time *</Label>
            <Input id="endTime" type="datetime-local" value={taskForm.endTime} onChange={(e) => setTaskForm(prev => ({ ...prev, endTime: e.target.value }))} className="bg-white/60" />
          </div>
        </div>

        <div className="mt-5">
          <Button onClick={handleLogTask} disabled={isLoggingTask} className="w-full md:w-auto px-8 transition-all duration-300 hover:shadow-lg">
            {isLoggingTask ? <><Spinner className="mr-2 h-4 w-4" /> Logging Task...</> : <><FiClipboard className="mr-2 h-4 w-4" /> Log Task</>}
          </Button>
        </div>
        <InlineMessage type={taskLogMessageType} message={taskLogMessage} />
      </GlassCard>

      {/* Today's Logged Tasks */}
      <GlassCard className="p-0 overflow-hidden">
        <div className="px-5 py-4 border-b border-border/50">
          <h3 className="text-sm font-semibold tracking-[-0.01em] text-foreground flex items-center gap-2">
            <FiCheckSquare className="w-4 h-4 text-primary" />
            Today's Logged Tasks ({loggedTasks.length})
          </h3>
        </div>
        <ScrollArea className="max-h-[400px]">
          {loggedTasks.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground text-sm">No tasks logged yet. Use the form above to log your first task.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50 bg-secondary/30">
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground tracking-[-0.01em]">Task ID</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground tracking-[-0.01em]">Type</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground tracking-[-0.01em]">Item</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground tracking-[-0.01em]">Qty</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground tracking-[-0.01em]">Location</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground tracking-[-0.01em]">Duration</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground tracking-[-0.01em]">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/30">
                  {loggedTasks.map((task, idx) => (
                    <tr key={task.task_id || idx} className="hover:bg-secondary/20 transition-colors duration-200">
                      <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{task.task_id}</td>
                      <td className="px-4 py-2.5 capitalize">{task.task_type}</td>
                      <td className="px-4 py-2.5 font-medium">{task.item}</td>
                      <td className="px-4 py-2.5">{task.quantity}</td>
                      <td className="px-4 py-2.5">{task.location}</td>
                      <td className="px-4 py-2.5">{task.duration_minutes}m</td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">{task.logged_at ? new Date(task.logged_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ScrollArea>
      </GlassCard>
    </div>
  )
}

// --- Peer Tasks Screen ---
function PeerTasksScreen({
  peerTasks,
  setPeerTasks,
  activeAgentId,
  setActiveAgentId,
}: {
  peerTasks: PeerTask[]
  setPeerTasks: React.Dispatch<React.SetStateAction<PeerTask[]>>
  activeAgentId: string | null
  setActiveAgentId: React.Dispatch<React.SetStateAction<string | null>>
}) {
  const [showAddModal, setShowAddModal] = useState(false)
  const [isAddingTask, setIsAddingTask] = useState(false)
  const [peerTaskForm, setPeerTaskForm] = useState({ description: '', requester: '', priority: 'medium', deadline: '' })
  const [peerMessage, setPeerMessage] = useState('')
  const [peerMessageType, setPeerMessageType] = useState<'success' | 'error' | ''>('')
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null)

  const pendingTasks = peerTasks.filter(t => (t.task_status ?? '').toLowerCase() === 'pending')
  const inProgressTasks = peerTasks.filter(t => {
    const s = (t.task_status ?? '').toLowerCase()
    return s === 'in_progress' || s === 'in-progress' || s === 'in progress'
  })
  const completedTasks = peerTasks.filter(t => (t.task_status ?? '').toLowerCase() === 'completed')

  const handleCreatePeerTask = async () => {
    if (!peerTaskForm.description || !peerTaskForm.requester || !peerTaskForm.deadline) {
      setPeerMessage('Please fill in all required fields.')
      setPeerMessageType('error')
      return
    }

    setIsAddingTask(true)
    setPeerMessage('')
    setActiveAgentId(PEER_TASK_AGENT)

    try {
      const message = `Create a new peer task: Description: ${peerTaskForm.description}, Requester: ${peerTaskForm.requester}, Priority: ${peerTaskForm.priority}, Deadline: ${peerTaskForm.deadline}`
      const result = await callAIAgent(message, PEER_TASK_AGENT)
      const data = safeParseResult(result)

      if (data && result?.success) {
        const newTask: PeerTask = {
          task_id: data?.task_id ?? `PTK-${Date.now().toString(36).toUpperCase()}`,
          description: data?.description ?? peerTaskForm.description,
          requester: data?.requester ?? peerTaskForm.requester,
          priority: data?.priority ?? peerTaskForm.priority,
          deadline: data?.deadline ?? peerTaskForm.deadline,
          task_status: data?.task_status ?? 'pending',
          completion_timestamp: data?.completion_timestamp ?? '',
          created_at: new Date().toISOString(),
        }
        setPeerTasks(prev => [newTask, ...prev])
        setPeerMessage(data?.summary_message ?? 'Peer task created successfully!')
        setPeerMessageType('success')
        setPeerTaskForm({ description: '', requester: '', priority: 'medium', deadline: '' })
        setShowAddModal(false)
      } else {
        setPeerMessage(result?.error ?? 'Failed to create peer task.')
        setPeerMessageType('error')
      }
    } catch (err) {
      setPeerMessage('An unexpected error occurred.')
      setPeerMessageType('error')
    } finally {
      setIsAddingTask(false)
      setActiveAgentId(null)
    }
  }

  const handleUpdateStatus = async (task: PeerTask, newStatus: string) => {
    setUpdatingTaskId(task.task_id)
    setActiveAgentId(PEER_TASK_AGENT)

    try {
      const message = `Update task ${task.task_id} status to ${newStatus}. Task details: Description: ${task.description}, Requester: ${task.requester}, Priority: ${task.priority}, Deadline: ${task.deadline}`
      const result = await callAIAgent(message, PEER_TASK_AGENT)

      if (result?.success) {
        setPeerTasks(prev => prev.map(t =>
          t.task_id === task.task_id
            ? { ...t, task_status: newStatus, completion_timestamp: newStatus === 'completed' ? new Date().toISOString() : t.completion_timestamp }
            : t
        ))
        setPeerMessage(`Task updated to ${newStatus}`)
        setPeerMessageType('success')
      } else {
        setPeerMessage(result?.error ?? 'Failed to update task status.')
        setPeerMessageType('error')
      }
    } catch (err) {
      setPeerMessage('An unexpected error occurred.')
      setPeerMessageType('error')
    } finally {
      setUpdatingTaskId(null)
      setActiveAgentId(null)
    }
  }

  function TaskColumn({ title, tasks, colorClass, headerBg }: { title: string; tasks: PeerTask[]; colorClass: string; headerBg: string }) {
    return (
      <div className="flex-1 min-w-[280px]">
        <div className={cn('rounded-t-[0.875rem] px-4 py-2.5 flex items-center justify-between', headerBg)}>
          <span className={cn('text-sm font-semibold tracking-[-0.01em]', colorClass)}>{title}</span>
          <Badge variant="secondary" className="text-xs">{tasks.length}</Badge>
        </div>
        <div className="bg-secondary/20 rounded-b-[0.875rem] border border-t-0 border-border/30 min-h-[200px]">
          <ScrollArea className="max-h-[500px]">
            <div className="p-3 space-y-3">
              {tasks.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No tasks</p>
              ) : (
                tasks.map((task, idx) => (
                  <GlassCard key={task.task_id || idx} className="p-4 space-y-3">
                    <p className="text-sm font-medium tracking-[-0.01em] leading-[1.55]">{task.description}</p>
                    <div className="flex items-center gap-2 flex-wrap">
                      <PriorityBadge priority={task.priority} />
                      <span className="text-xs text-muted-foreground flex items-center gap-1"><FiUser className="w-3 h-3" />{task.requester}</span>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <FiCalendar className="w-3 h-3" />
                      <span>Due: {task.deadline}</span>
                    </div>
                    <div className="flex gap-2 pt-1">
                      {(task.task_status ?? '').toLowerCase() === 'pending' && (
                        <Button size="sm" variant="outline" className="text-xs h-7 px-2.5" onClick={() => handleUpdateStatus(task, 'in_progress')} disabled={updatingTaskId === task.task_id}>
                          {updatingTaskId === task.task_id ? <Spinner className="w-3 h-3" /> : <><FiArrowRight className="w-3 h-3 mr-1" />Start</>}
                        </Button>
                      )}
                      {((task.task_status ?? '').toLowerCase() === 'in_progress' || (task.task_status ?? '').toLowerCase() === 'in-progress' || (task.task_status ?? '').toLowerCase() === 'in progress') && (
                        <Button size="sm" variant="outline" className="text-xs h-7 px-2.5" onClick={() => handleUpdateStatus(task, 'completed')} disabled={updatingTaskId === task.task_id}>
                          {updatingTaskId === task.task_id ? <Spinner className="w-3 h-3" /> : <><FiCheckSquare className="w-3 h-3 mr-1" />Complete</>}
                        </Button>
                      )}
                      {(task.task_status ?? '').toLowerCase() === 'completed' && task.completion_timestamp && (
                        <span className="text-xs text-muted-foreground">Done {new Date(task.completion_timestamp).toLocaleDateString()}</span>
                      )}
                    </div>
                  </GlassCard>
                ))
              )}
            </div>
          </ScrollArea>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-[-0.01em] leading-[1.55] text-foreground">Peer Tasks</h2>
          <p className="text-sm text-muted-foreground tracking-[-0.01em]">Create and track peer-requested tasks</p>
        </div>
        <Button onClick={() => setShowAddModal(true)} className="transition-all duration-300 hover:shadow-lg">
          <FiPlus className="mr-2 w-4 h-4" /> Add Task
        </Button>
      </div>

      <InlineMessage type={peerMessageType} message={peerMessage} />

      <div className="flex gap-4 overflow-x-auto pb-2">
        <TaskColumn title="Pending" tasks={pendingTasks} colorClass="text-amber-700" headerBg="bg-amber-50 border border-b-0 border-amber-200" />
        <TaskColumn title="In Progress" tasks={inProgressTasks} colorClass="text-blue-700" headerBg="bg-blue-50 border border-b-0 border-blue-200" />
        <TaskColumn title="Completed" tasks={completedTasks} colorClass="text-emerald-700" headerBg="bg-emerald-50 border border-b-0 border-emerald-200" />
      </div>

      {/* Add Task Dialog */}
      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="backdrop-blur-[16px] bg-white/90 border border-white/[0.18] rounded-[0.875rem] shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold tracking-[-0.01em]">Create Peer Task</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">Assign a new task to a peer for accountability.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label htmlFor="peerDesc" className="text-xs font-medium text-muted-foreground">Description *</Label>
              <Textarea id="peerDesc" placeholder="Describe the task..." value={peerTaskForm.description} onChange={(e) => setPeerTaskForm(prev => ({ ...prev, description: e.target.value }))} rows={3} className="bg-white/60" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="peerReq" className="text-xs font-medium text-muted-foreground">Requester Name *</Label>
              <Input id="peerReq" placeholder="e.g. Sarah M." value={peerTaskForm.requester} onChange={(e) => setPeerTaskForm(prev => ({ ...prev, requester: e.target.value }))} className="bg-white/60" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="peerPriority" className="text-xs font-medium text-muted-foreground">Priority</Label>
              <Select value={peerTaskForm.priority} onValueChange={(v) => setPeerTaskForm(prev => ({ ...prev, priority: v }))}>
                <SelectTrigger id="peerPriority" className="bg-white/60">
                  <SelectValue placeholder="Select priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="peerDeadline" className="text-xs font-medium text-muted-foreground">Deadline *</Label>
              <Input id="peerDeadline" type="date" value={peerTaskForm.deadline} onChange={(e) => setPeerTaskForm(prev => ({ ...prev, deadline: e.target.value }))} className="bg-white/60" />
            </div>
            <Button onClick={handleCreatePeerTask} disabled={isAddingTask} className="w-full transition-all duration-300 hover:shadow-lg">
              {isAddingTask ? <><Spinner className="mr-2 h-4 w-4" /> Creating...</> : 'Create Task'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// --- Reports Screen ---
function ReportsScreen({
  loggedTasks,
  peerTasks,
  activeAgentId,
  setActiveAgentId,
}: {
  loggedTasks: LoggedTask[]
  peerTasks: PeerTask[]
  activeAgentId: string | null
  setActiveAgentId: React.Dispatch<React.SetStateAction<string | null>>
}) {
  const [reportType, setReportType] = useState<'individual' | 'team'>('individual')
  const [dateRange, setDateRange] = useState({ start: '', end: '' })
  const [generatedReports, setGeneratedReports] = useState<GeneratedReport[]>([])
  const [isGeneratingReport, setIsGeneratingReport] = useState(false)
  const [selectedReport, setSelectedReport] = useState<GeneratedReport | null>(null)
  const [reportMessage, setReportMessage] = useState('')
  const [reportMessageType, setReportMessageType] = useState<'success' | 'error' | ''>('')

  const handleGenerateReport = async () => {
    if (!dateRange.start || !dateRange.end) {
      setReportMessage('Please select both start and end dates.')
      setReportMessageType('error')
      return
    }

    setIsGeneratingReport(true)
    setReportMessage('')
    setActiveAgentId(REPORT_GENERATOR_AGENT)

    try {
      const message = `Generate a ${reportType} accountability report for the period ${dateRange.start} to ${dateRange.end}. Task Logs: ${JSON.stringify(loggedTasks)}. Peer Tasks: ${JSON.stringify(peerTasks)}. Calculate time allocation, completion rates, and provide a comprehensive summary.`
      const result = await callAIAgent(message, REPORT_GENERATOR_AGENT)
      const data = safeParseResult(result)

      if (data && result?.success) {
        const artifactFiles = Array.isArray(result?.module_outputs?.artifact_files) ? result.module_outputs.artifact_files : []
        const newReport: GeneratedReport = {
          report_id: data?.report_id ?? `RPT-${Date.now().toString(36).toUpperCase()}`,
          report_type: data?.report_type ?? reportType,
          date_range_start: data?.date_range_start ?? dateRange.start,
          date_range_end: data?.date_range_end ?? dateRange.end,
          total_tasks_logged: data?.total_tasks_logged ?? String(loggedTasks.length),
          total_hours_worked: data?.total_hours_worked ?? '0',
          tasks_by_type: data?.tasks_by_type ?? '',
          peer_tasks_total: data?.peer_tasks_total ?? String(peerTasks.length),
          peer_tasks_completed: data?.peer_tasks_completed ?? '0',
          completion_rate: data?.completion_rate ?? '0%',
          report_summary: data?.report_summary ?? '',
          doc_link: data?.doc_link ?? '',
          generated_at: new Date().toISOString(),
          artifact_files: artifactFiles.map((f: any) => ({ file_url: f?.file_url ?? '', name: f?.name ?? '', format_type: f?.format_type ?? '' })),
        }
        setGeneratedReports(prev => [newReport, ...prev])
        setSelectedReport(newReport)
        setReportMessage('Report generated successfully!')
        setReportMessageType('success')
      } else {
        setReportMessage(result?.error ?? 'Failed to generate report.')
        setReportMessageType('error')
      }
    } catch (err) {
      setReportMessage('An unexpected error occurred.')
      setReportMessageType('error')
    } finally {
      setIsGeneratingReport(false)
      setActiveAgentId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-[-0.01em] leading-[1.55] text-foreground">Reports</h2>
        <p className="text-sm text-muted-foreground tracking-[-0.01em]">Generate accountability reports with time allocation and completion analysis</p>
      </div>

      {/* Controls */}
      <GlassCard className="p-6">
        <div className="flex flex-col md:flex-row gap-4 items-end">
          <div className="space-y-1.5 flex-shrink-0">
            <Label className="text-xs font-medium text-muted-foreground">Report Type</Label>
            <Tabs value={reportType} onValueChange={(v) => setReportType(v as 'individual' | 'team')}>
              <TabsList className="bg-secondary/50">
                <TabsTrigger value="individual" className="text-xs">Individual</TabsTrigger>
                <TabsTrigger value="team" className="text-xs">Team</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <div className="space-y-1.5 flex-1 min-w-[140px]">
            <Label htmlFor="reportStart" className="text-xs font-medium text-muted-foreground">Start Date *</Label>
            <Input id="reportStart" type="date" value={dateRange.start} onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))} className="bg-white/60" />
          </div>
          <div className="space-y-1.5 flex-1 min-w-[140px]">
            <Label htmlFor="reportEnd" className="text-xs font-medium text-muted-foreground">End Date *</Label>
            <Input id="reportEnd" type="date" value={dateRange.end} onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))} className="bg-white/60" />
          </div>
          <Button onClick={handleGenerateReport} disabled={isGeneratingReport} className="px-6 transition-all duration-300 hover:shadow-lg flex-shrink-0">
            {isGeneratingReport ? <><Spinner className="mr-2 h-4 w-4" /> Generating...</> : <><FiFileText className="mr-2 h-4 w-4" /> Generate Report</>}
          </Button>
        </div>
        <InlineMessage type={reportMessageType} message={reportMessage} />
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Report History */}
        <GlassCard className="p-0 overflow-hidden lg:col-span-1">
          <div className="px-5 py-4 border-b border-border/50">
            <h3 className="text-sm font-semibold tracking-[-0.01em] text-foreground">Report History</h3>
          </div>
          <ScrollArea className="max-h-[500px]">
            {generatedReports.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-sm">No reports generated yet.</div>
            ) : (
              <div className="divide-y divide-border/30">
                {generatedReports.map((report, idx) => (
                  <button
                    key={report.report_id || idx}
                    onClick={() => setSelectedReport(report)}
                    className={cn(
                      'w-full text-left px-5 py-3.5 hover:bg-secondary/30 transition-colors duration-200',
                      selectedReport?.report_id === report.report_id ? 'bg-secondary/40 border-l-2 border-l-primary' : ''
                    )}
                  >
                    <p className="text-sm font-medium tracking-[-0.01em] capitalize">{report.report_type} Report</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{report.date_range_start} to {report.date_range_end}</p>
                    <p className="text-xs text-muted-foreground">{report.generated_at ? new Date(report.generated_at).toLocaleString() : ''}</p>
                  </button>
                ))}
              </div>
            )}
          </ScrollArea>
        </GlassCard>

        {/* Report Preview */}
        <GlassCard className="p-0 overflow-hidden lg:col-span-2">
          <div className="px-5 py-4 border-b border-border/50">
            <h3 className="text-sm font-semibold tracking-[-0.01em] text-foreground">Report Preview</h3>
          </div>
          <ScrollArea className="max-h-[500px]">
            {!selectedReport ? (
              <div className="p-8 text-center text-muted-foreground text-sm">Select or generate a report to preview.</div>
            ) : (
              <div className="p-5 space-y-5">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h3 className="text-lg font-semibold tracking-[-0.01em] capitalize">{selectedReport.report_type} Accountability Report</h3>
                    <p className="text-xs text-muted-foreground">{selectedReport.date_range_start} to {selectedReport.date_range_end}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs font-mono">{selectedReport.report_id}</Badge>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-secondary/30 rounded-[0.875rem] p-3 text-center">
                    <p className="text-lg font-semibold text-foreground">{selectedReport.total_tasks_logged}</p>
                    <p className="text-xs text-muted-foreground">Tasks Logged</p>
                  </div>
                  <div className="bg-secondary/30 rounded-[0.875rem] p-3 text-center">
                    <p className="text-lg font-semibold text-foreground">{selectedReport.total_hours_worked}</p>
                    <p className="text-xs text-muted-foreground">Hours Worked</p>
                  </div>
                  <div className="bg-secondary/30 rounded-[0.875rem] p-3 text-center">
                    <p className="text-lg font-semibold text-foreground">{selectedReport.peer_tasks_completed}/{selectedReport.peer_tasks_total}</p>
                    <p className="text-xs text-muted-foreground">Peer Tasks Done</p>
                  </div>
                  <div className="bg-secondary/30 rounded-[0.875rem] p-3 text-center">
                    <p className="text-lg font-semibold text-foreground">{selectedReport.completion_rate}</p>
                    <p className="text-xs text-muted-foreground">Completion Rate</p>
                  </div>
                </div>

                {selectedReport.tasks_by_type && (
                  <div>
                    <h4 className="text-sm font-semibold tracking-[-0.01em] mb-2">Tasks by Type</h4>
                    <div className="text-sm text-muted-foreground bg-secondary/20 rounded-[0.875rem] p-3">
                      {renderMarkdown(typeof selectedReport.tasks_by_type === 'string' ? selectedReport.tasks_by_type : JSON.stringify(selectedReport.tasks_by_type, null, 2))}
                    </div>
                  </div>
                )}

                {selectedReport.report_summary && (
                  <div>
                    <h4 className="text-sm font-semibold tracking-[-0.01em] mb-2">Summary</h4>
                    <div className="text-sm text-foreground bg-secondary/20 rounded-[0.875rem] p-4 leading-[1.55]">
                      {renderMarkdown(selectedReport.report_summary)}
                    </div>
                  </div>
                )}

                {selectedReport.doc_link && (
                  <a href={selectedReport.doc_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
                    <FiExternalLink className="w-4 h-4" /> View Full Document
                  </a>
                )}

                {Array.isArray(selectedReport.artifact_files) && selectedReport.artifact_files.length > 0 && (
                  <div>
                    <h4 className="text-sm font-semibold tracking-[-0.01em] mb-2">Downloadable Files</h4>
                    <div className="space-y-2">
                      {selectedReport.artifact_files.map((file, idx) => (
                        <a
                          key={idx}
                          href={file.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-3 p-3 bg-secondary/30 rounded-[0.875rem] hover:bg-secondary/50 transition-colors duration-200"
                        >
                          <FiDownload className="w-4 h-4 text-primary flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{file.name || 'Download File'}</p>
                            <p className="text-xs text-muted-foreground uppercase">{file.format_type}</p>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </ScrollArea>
        </GlassCard>
      </div>
    </div>
  )
}

// --- Agent Status ---
function AgentStatusPanel({ activeAgentId }: { activeAgentId: string | null }) {
  const agents = [
    { id: TASK_LOGGING_AGENT, name: 'Task Logging Agent', purpose: 'Logs shipping tasks with time tracking' },
    { id: PEER_TASK_AGENT, name: 'Peer Task Agent', purpose: 'Manages peer-requested task workflows' },
    { id: REPORT_GENERATOR_AGENT, name: 'Report Generator Agent', purpose: 'Creates accountability reports' },
  ]

  return (
    <GlassCard className="p-4 mt-6">
      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
        <FiActivity className="w-3.5 h-3.5" /> Agent Status
      </h4>
      <div className="space-y-2">
        {agents.map(agent => (
          <div key={agent.id} className="flex items-center gap-3 text-xs">
            <div className={cn(
              'w-2 h-2 rounded-full flex-shrink-0 transition-colors duration-300',
              activeAgentId === agent.id ? 'bg-emerald-500 animate-pulse' : 'bg-muted-foreground/30'
            )} />
            <div className="flex-1 min-w-0">
              <span className="font-medium text-foreground">{agent.name}</span>
              <p className="text-muted-foreground truncate">{agent.purpose}</p>
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  )
}

// === MAIN PAGE ===
export default function Page() {
  const [activeScreen, setActiveScreen] = useState<ScreenType>('dashboard')
  const [teamMember, setTeamMember] = useState('Team Member')
  const [showSampleData, setShowSampleData] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  const [loggedTasks, setLoggedTasks] = useState<LoggedTask[]>([])
  const [peerTasks, setPeerTasks] = useState<PeerTask[]>([])

  const [currentTime, setCurrentTime] = useState('')

  useEffect(() => {
    const updateTime = () => {
      setCurrentTime(new Date().toLocaleString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      }))
    }
    updateTime()
    const interval = setInterval(updateTime, 60000)
    return () => clearInterval(interval)
  }, [])

  const displayedLoggedTasks = showSampleData && loggedTasks.length === 0 ? SAMPLE_LOGGED_TASKS : loggedTasks
  const displayedPeerTasks = showSampleData && peerTasks.length === 0 ? SAMPLE_PEER_TASKS : peerTasks

  const navItems: Array<{ key: ScreenType; label: string; icon: React.ReactNode }> = [
    { key: 'dashboard', label: 'Dashboard', icon: <FiHome className="w-4 h-4" /> },
    { key: 'taskLogger', label: 'Task Logger', icon: <FiClipboard className="w-4 h-4" /> },
    { key: 'peerTasks', label: 'Peer Tasks', icon: <FiUsers className="w-4 h-4" /> },
    { key: 'reports', label: 'Reports', icon: <FiFileText className="w-4 h-4" /> },
  ]

  return (
    <ErrorBoundary>
      <div
        className="min-h-screen flex font-sans"
        style={{ background: 'linear-gradient(135deg, hsl(120 25% 96%) 0%, hsl(140 30% 94%) 35%, hsl(160 25% 95%) 70%, hsl(100 20% 96%) 100%)' }}
      >
        {/* Sidebar */}
        <aside className="w-64 flex-shrink-0 backdrop-blur-[16px] bg-white/60 border-r border-white/[0.18] flex flex-col h-screen sticky top-0">
          {/* Logo */}
          <div className="px-5 py-5 border-b border-border/30">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[0.875rem] bg-primary flex items-center justify-center">
                <FiPackage className="w-5 h-5 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-base font-semibold tracking-[-0.01em] text-foreground leading-tight">ShipTrack</h1>
                <p className="text-[10px] text-muted-foreground tracking-wider uppercase">Accountability Hub</p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 space-y-1">
            {navItems.map(item => (
              <NavItem
                key={item.key}
                icon={item.icon}
                label={item.label}
                active={activeScreen === item.key}
                onClick={() => setActiveScreen(item.key)}
              />
            ))}
          </nav>

          {/* Agent Status */}
          <div className="px-3 pb-4">
            <AgentStatusPanel activeAgentId={activeAgentId} />
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 flex flex-col min-h-screen">
          {/* Header */}
          <header className="backdrop-blur-[16px] bg-white/50 border-b border-white/[0.18] px-6 py-3.5 flex items-center justify-between sticky top-0 z-10">
            <div className="flex items-center gap-4">
              <Input
                value={teamMember}
                onChange={(e) => setTeamMember(e.target.value)}
                className="bg-white/60 w-48 h-9 text-sm font-medium"
                placeholder="Your name"
              />
              <span className="text-xs text-muted-foreground hidden sm:inline-block">{currentTime}</span>
            </div>
            <div className="flex items-center gap-3">
              <Label htmlFor="sampleToggle" className="text-xs font-medium text-muted-foreground cursor-pointer">Sample Data</Label>
              <Switch id="sampleToggle" checked={showSampleData} onCheckedChange={setShowSampleData} />
            </div>
          </header>

          {/* Screen Content */}
          <div className="flex-1 p-6 overflow-y-auto">
            {activeScreen === 'dashboard' && (
              <DashboardScreen loggedTasks={displayedLoggedTasks} peerTasks={displayedPeerTasks} />
            )}
            {activeScreen === 'taskLogger' && (
              <TaskLoggerScreen
                loggedTasks={displayedLoggedTasks}
                setLoggedTasks={setLoggedTasks}
                activeAgentId={activeAgentId}
                setActiveAgentId={setActiveAgentId}
              />
            )}
            {activeScreen === 'peerTasks' && (
              <PeerTasksScreen
                peerTasks={displayedPeerTasks}
                setPeerTasks={setPeerTasks}
                activeAgentId={activeAgentId}
                setActiveAgentId={setActiveAgentId}
              />
            )}
            {activeScreen === 'reports' && (
              <ReportsScreen
                loggedTasks={displayedLoggedTasks}
                peerTasks={displayedPeerTasks}
                activeAgentId={activeAgentId}
                setActiveAgentId={setActiveAgentId}
              />
            )}
          </div>
        </main>
      </div>
    </ErrorBoundary>
  )
}
