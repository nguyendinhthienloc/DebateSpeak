import { useEffect, useState } from 'react';
import { useSession } from '../../auth/session';
import { countdownLeft } from '../../rooms/clock';
import type { ReportState, RoomSnapshot } from '../../rooms/contracts';
import { fatal, useRoom } from '../../rooms/useRoom';
import { AgreeView } from './AgreeView';
import { InviteView } from './InviteView';
import { ListenerView } from './ListenerView';
import { LiveStage } from './LiveStage';
import { RoomNotice } from './RoomNotice';
import { WrapUp } from './WrapUp';
import './rooms.css';

function Closed({ room, userId }: { room: RoomSnapshot; userId?: string }) {
  if (room.end_reason === 'EXPIRED') {
    return <RoomNotice title="This invite no longer works" createAction>Ask your partner for a new code, or create a room.</RoomNotice>;
  }
  const creator = room.participants.find(person => person.is_creator);
  const who = creator?.user_id === userId ? 'You' : creator?.display_name ?? 'The host';
  return <RoomNotice title={`${who} closed this room`}>The debate did not start, and no audio was shared.</RoomNotice>;
}

/** One page for a room in every state: invite, agree, the live stage, wrap up, or why it closed. */
export function RoomPage({ roomId, onStage }: { roomId: string; onStage: (on: boolean) => void }) {
  const { session } = useSession();
  const { room, error, apply, refresh } = useRoom(roomId);
  const [firstRoom, setFirstRoom] = useState<RoomSnapshot>();
  if (room && !firstRoom) setFirstRoom(room);
  // Opening the page on a debate already under way means a reload or a return: rejoin muted.
  const rejoined = firstRoom?.status === 'LIVE' && countdownLeft(firstRoom, Date.parse(firstRoom.server_now)) === 0;
  const listening = room?.viewer === 'LISTENER';
  // A listener's view turns the stage on by itself, only while it shows one.
  const staged = !listening && (room?.status === 'LIVE' || room?.status === 'ENDED');
  useEffect(() => { onStage(staged); }, [staged, onStage]);
  useEffect(() => () => onStage(false), [onStage]);
  const [report, setReport] = useState<ReportState>();
  const [seen, setSeen] = useState(room);
  const [partnerLeft, setPartnerLeft] = useState<string>();
  const [left, setLeft] = useState(false);
  // The mic picked in the lobby, used when the debate connects.
  const [micId, setMicId] = useState<string>();
  if (room !== seen) {
    // A guest who leaves before the start sends the room back to LOBBY with one seat.
    const gone = seen?.participants.find(person => !room?.participants.some(other => other.user_id === person.user_id));
    setSeen(room);
    setPartnerLeft(room?.status === 'LOBBY' && gone ? gone.display_name : room && room.participants.length > 1 ? undefined : partnerLeft);
  }

  if (left) return <RoomNotice title="You left the room">No audio was shared.</RoomNotice>;
  // Also for a room already on screen: leaving it in another tab ends access here.
  if (fatal(error) && room?.status !== 'ENDED' && room?.status !== 'CANCELLED') {
    return <RoomNotice title="This room is not available">You may not be part of it, or it may no longer exist.</RoomNotice>;
  }
  if (!room) {
    return <p className="small muted" role="status">{error ? 'The room could not be reached. Trying again…' : 'Opening the room…'}</p>;
  }

  return <div data-testid="room-view" data-status={room.status}>
    {listening ? <ListenerView room={room} onStage={onStage} />
      : room.status === 'CANCELLED' ? <Closed room={room} userId={session?.user.id} />
      : room.status === 'LOBBY' ? <InviteView room={room} onChange={apply} partnerLeft={partnerLeft} />
      : room.status === 'READY' ? <AgreeView room={room} onChange={apply} onLeft={() => setLeft(true)} onMicChoice={setMicId} />
      : room.status === 'LIVE' ? <LiveStage room={room} onChange={apply} onRefresh={refresh} rejoined={rejoined} deviceId={micId} report={report} onReport={setReport} />
      : <WrapUp room={room} userId={session?.user.id} report={report} onReport={setReport} />}
  </div>;
}
