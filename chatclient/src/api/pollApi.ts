import apiClient from './axiosConfig';
import type { Poll, CreatePollRequest, UpdatePollRequest } from '../types';

export const pollApi = {
  createPoll: async (request: CreatePollRequest): Promise<Poll> => {
    const response = await apiClient.post('/polls', request);
    return response.data;
  },

  getPoll: async (pollId: number): Promise<Poll> => {
    const response = await apiClient.get(`/polls/${pollId}`);
    return response.data;
  },

  getPollByMessageId: async (messageId: number): Promise<Poll> => {
    const response = await apiClient.get(`/polls/message/${messageId}`);
    return response.data;
  },

  updatePoll: async (pollId: number, request: UpdatePollRequest): Promise<Poll> => {
    const response = await apiClient.put(`/polls/${pollId}`, request);
    return response.data;
  },

  vote: async (pollId: number, optionId: number): Promise<Poll> => {
    const response = await apiClient.post(`/polls/${pollId}/vote`, null, {
      params: { optionId },
    });
    return response.data;
  },

  closePoll: async (pollId: number): Promise<Poll> => {
    const response = await apiClient.post(`/polls/${pollId}/close`);
    return response.data;
  },

  reopenPoll: async (pollId: number): Promise<Poll> => {
    const response = await apiClient.post(`/polls/${pollId}/reopen`);
    return response.data;
  },

  deletePoll: async (pollId: number): Promise<void> => {
    await apiClient.delete(`/polls/${pollId}`);
  },
};
