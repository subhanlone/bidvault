import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { refreshAuction } from '../queries/auctions';
import { connectSocket } from '../services/socket';

/**
 * Keeps the socket subscribed to one auction's room while the screen is open. Nothing is sent while
 * the socket is disconnected: Socket.IO would buffer it and flush it on connect, so a screen left
 * early could queue a subscribe and an unsubscribe that reach the server together. Rooms live on
 * one connection and are not restored on reconnect, so the `connect` listener, which fires on the
 * first connection and every reconnection, puts the screen back in its room. A disconnected socket
 * has no room, so there is nothing to leave.
 *
 * Every join also brings the auction and its bids up to date, for what happened before the page was
 * in the room: while the connection was opening, or while it was down.
 */
export function useAuctionRoom(auctionId: string | undefined): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!auctionId) return;
    const socket = connectSocket();
    const join = (restart: boolean) => {
      socket.emit('auction:subscribe', auctionId);
      void refreshAuction(queryClient, auctionId, restart);
    };
    const onConnect = () => join(true);
    if (socket.connected) join(false);
    socket.on('connect', onConnect);
    return () => {
      socket.off('connect', onConnect);
      if (socket.connected) socket.emit('auction:unsubscribe', auctionId);
    };
  }, [auctionId, queryClient]);
}
