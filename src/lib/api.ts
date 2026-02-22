import axios from 'axios';
import {
    ProjectPlannerOutput,
    ValidateOutput,
    ClarifyOutput
} from '@/types/index';

const api = axios.create({
    baseURL: '/api',
    headers: {
        'Content-Type': 'application/json',
    },
});

export const projectPlannerApi = {
    projectPlanner: async (description: string, constraints?: any): Promise<ProjectPlannerOutput> => {
        const response = await api.post<ProjectPlannerOutput>('/project-planner', {
            description,
            constraints,
        });
        return response.data;
    },
};

export const validateApi = {
    validate: async (tasks: any[], constraints?: any): Promise<ValidateOutput> => {
        const response = await api.post<ValidateOutput>('/validate', {
            tasks,
            constraints,
        });
        return response.data;
    },
};

export const clarifyApi = {
    clarify: async (description: string, constraints?: any): Promise<ClarifyOutput> => {
        const response = await api.post<ClarifyOutput>('/clarify', {
            description,
            constraints,
        });
        return response.data;
    },
};

export default api;
