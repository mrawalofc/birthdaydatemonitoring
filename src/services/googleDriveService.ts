import { auth } from '../lib/firebase';
import { GoogleAuthProvider, reauthenticateWithPopup, linkWithPopup } from 'firebase/auth';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export interface DriveBackup {
  id: string;
  name: string;
  modifiedTime: string;
}

export class GoogleDriveService {
  private static accessToken: string | null = null;

  static async authorize(): Promise<string | null> {
    const user = auth.currentUser;
    if (!user) return null;

    const provider = new GoogleAuthProvider();
    provider.addScope(DRIVE_SCOPE);

    try {
      // linkWithPopup is for adding the Drive scope to an existing Google user
      const result = await linkWithPopup(user, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      this.accessToken = credential?.accessToken || null;
      return this.accessToken;
    } catch (error: any) {
      if (error.code === 'auth/credential-already-in-use') {
        const result = await reauthenticateWithPopup(user, provider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        this.accessToken = credential?.accessToken || null;
        return this.accessToken;
      }
      throw error;
    }
  }

  private static async getAccessToken(allowPopup = false): Promise<string | null> {
    if (this.accessToken) return this.accessToken;

    const user = auth.currentUser;
    if (!user) return null;

    if (!allowPopup) {
      // If we are in a background process (like auto-sync), we can't show a popup.
      // We rely on the fact that the token might have been cached earlier.
      return null;
    }

    return this.authorize();
  }

  static async listBackups(): Promise<DriveBackup[]> {
    const token = await this.getAccessToken(true);
    if (!token) throw new Error('AUTHORIZATION_REQUIRED');

    const query = encodeURIComponent("name contains 'love_world_backup' and mimeType = 'application/json' and trashed = false");
    const response = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('Drive List Error:', errText);
      throw new Error(`Failed to list backups: ${response.status} ${errText}`);
    }
    const data = await response.json();
    return data.files;
  }

  static async uploadBackup(data: any, fileName?: string): Promise<void> {
    const token = await this.getAccessToken(true);
    if (!token) throw new Error('AUTHORIZATION_REQUIRED');

    const name = fileName || `love_world_full_backup_${new Date().toISOString().split('T')[0]}.json`;
    const metadata = {
      name: name,
      mimeType: 'application/json',
    };

    const boundary = '-------314159265358979323846';
    const delimiter = "\r\n--" + boundary + "\r\n";
    const close_delim = "\r\n--" + boundary + "--";

    const contentType = "application/json";
    const body =
        delimiter +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify(metadata) +
        delimiter +
        'Content-Type: ' + contentType + '\r\n\r\n' +
        JSON.stringify(data) +
        close_delim;

    const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: { 
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body: body
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('Drive Upload Error:', errText);
      throw new Error(`Failed to upload backup: ${response.status} ${errText}`);
    }
  }

  static async downloadBackup(fileId: string): Promise<any> {
    const token = await this.getAccessToken(true);
    if (!token) throw new Error('AUTHORIZATION_REQUIRED');

    const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('Drive Download Error:', errText);
      throw new Error(`Failed to download backup: ${response.status} ${errText}`);
    }
    return await response.json();
  }
}
