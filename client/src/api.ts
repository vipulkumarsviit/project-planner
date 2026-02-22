import axios from 'axios';
import {
    DecomposeResponse,
    ValidateResponse,
    ClarifyResponse
} from './types';

const api = axios.create({
    baseURL: '/api',
    headers: {
        'Content-Type': 'application/json',
    },
});

export const decomposeApi = {
    decompose: async (description: string, constraints?: any): Promise<DecomposeResponse> => {
        const response = await api.post<DecomposeResponse>('/decompose', {
            description,
            constraints,
        });
        return response.data;
    },
};

export const validateApi = {
    validate: async (tasks: any[], constraints?: any): Promise<ValidateResponse> => {
        const response = await api.post<ValidateResponse>('/validate', {
            tasks,
            constraints,
        });
        return response.data;
    },
};

export const clarifyApi = {
    clarify: async (description: string, constraints?: any): Promise<ClarifyResponse> => {
        const response = await api.post<ClarifyResponse>('/clarify', {
            description,
            constraints,
        });
        return response.data;
    },
};

export default api;
