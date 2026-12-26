# WebDAV

Stores FYMS backups on cloud storage or a NAS that supports WebDAV, and gets them back from there.

## How to use it

1. Create an app password with your storage service. Most services don’t accept your sign-in password.
2. Enter the URL, username and app password, save, then select Test connection. It creates the folder, writes a small file, reads it back and deletes it.
3. Create a cloud backup under System → Maintenance → Backup & restore.

- You can add several profiles to back up to different places.
- For a NAS on your local network, turn on Allow local network access under Permissions.
- FYMS encrypts backups before they are sent, so neither this plugin nor the storage service can read them. **You need the recovery key to open them. Keep it somewhere else, not on the same storage as the backups.**

## Files on the storage

Everything is in the folder you enter, with names that start with `fyms-` and end with `.age`. A file being uploaded also has `.part` at the end. It is renamed only after the upload is finished and its size is checked, so any file without `.part` is complete.

You can open backups without FYMS. Install [age](https://github.com/FiloSottile/age), save the recovery key to a file, then run

```
age -d -i recovery-key.txt backup.json.gz.age | gunzip > backup.json
```
