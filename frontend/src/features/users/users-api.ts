
import { apiClient } from "@/lib/api-client";
import type { AuthUser } from "@/features/auth/auth-api";

//Standard apiSuccess 
interface ApiSuccess<T> {
    success: true;
    message: string;
    data: T;
}

//Fields supported for update
export interface UpdateMyProfileInput {
    name?: string;
    phone?: string | null;
}

//Retrieve the authenticated user's profile.  Reuses the existing authentication API implementation.

export {
    getCurrentUser as getMyProfile,
} from "@/features/auth/auth-api";

/**
 * Update the authenticated user's profile.
 */
export async function updateMyProfile(
    accessToken: string,
    updates: UpdateMyProfileInput,
): Promise<AuthUser> {
    if (
        updates.name === undefined &&
        updates.phone === undefined
    ) {
        throw new Error("At least one profile field must be provided.");
    }

    const response = await apiClient.patch<
        ApiSuccess<{ user: AuthUser }>
    >(
        "/users/me",
        updates,
        {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        },
    );

    return response.data.data.user;
}

// Permanently delete the authenticated user's account. The backend clears the refresh-token cookie after successful database deletion.
export async function deleteMyAccount(
    accessToken: string,
): Promise<void> {
    await apiClient.delete<void>(
        "/users/me",
        {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        },
    );
}

export interface RequestEmailChangeInput {
    newEmail: string;
    currentPassword: string;
}

export interface RequestEmailChangeResult {
    requestId: string;
    expiresIn: number;
}

export interface ConfirmEmailChangeInput {
    requestId: string;
    code: string;
}

export async function requestEmailChange(
    accessToken: string,
    input: RequestEmailChangeInput,
): Promise<RequestEmailChangeResult> {
    const response = await apiClient.post<ApiSuccess<RequestEmailChangeResult>>(
        "/users/me/email-change",
        input,
        { headers: { Authorization: `Bearer ${accessToken}` } },
    );

    return response.data.data;
}

export async function confirmEmailChange(
    accessToken: string,
    input: ConfirmEmailChangeInput,
): Promise<void> {
    await apiClient.post<void>(
        "/users/me/email-change/confirm",
        input,
        { headers: { Authorization: `Bearer ${accessToken}` } },
    );
}
