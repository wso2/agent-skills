/*
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import type { SuiteServer } from './suite.mjs';

interface SignIn {
  name?: string;
  authFrom?: string;
  authServer?: string;
  clientId: string;
  callbackPort: number;
  scope?: string;
}

/** A server whose token comes from a command: the program, then its arguments. It never signs in. */
interface CommandToken {
  name?: string;
  url?: string;
  tokenCommand: string[];
  clientId?: string;
  callbackPort?: number;
}

export type Server = (SignIn & ({ url: string; resource?: string } | { url?: string; resource: string })) | CommandToken;

export interface TokenOptions {
  browser?: boolean;
  openUrl?: ((url: string) => void) | null;
  minTtl?: number;
  force?: boolean;
  stateDir?: string;
  authServer?: string;
  /** Working folder of a tokenCommand; default the current folder. */
  cwd?: string;
  /** How long a tokenCommand may run; default 30 000 ms. */
  commandTimeoutMs?: number;
}

export interface Token {
  token: string;
  /** For a tokenCommand: the JWT's exp, else the current time (and expiryUnknown). */
  expiresAt: number;
  via: 'cache' | 'refresh' | 'browser' | 'command';
  /** Set when a tokenCommand printed a token that is not a JWT, so its expiry cannot be read. */
  expiryUnknown?: true;
}

export class LoginError extends Error {
  step: string;
}

export function getToken(server: Server | SuiteServer, options?: TokenOptions): Promise<Token>;
export function checkUrl(url: string, step?: string): URL;
export function checkTokenCommand(command: unknown, step?: string): void;
export function checkResource(resource: string | undefined, scope: string | undefined, step?: string): void;
export function statePath(url: string, clientId: string, stateDir?: string): string;
export function logout(server: Server | SuiteServer, stateDir?: string): void;
export function logoutAll(stateDir?: string): number;
export function loginMain(args: string[], options?: { dir?: string }): Promise<number>;
