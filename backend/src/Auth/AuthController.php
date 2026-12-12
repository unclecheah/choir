<?php

declare(strict_types=1);

namespace Choir\Auth;

final class AuthController
{
	private const METHODS = [
		'state' => 'GET', 'pending' => 'GET',
		'login' => 'POST', 'logout' => 'POST', 'signup' => 'POST', 'verify' => 'POST',
		'request-reset' => 'POST', 'reset' => 'POST', 'invite' => 'POST', 'approve' => 'POST',
	];

	private ?AuthStore $store = null;
	private array $config;
	private array $features;
	private AuthSession $session;

	public function __construct(private readonly string $webRoot, private readonly string $configPath)
	{
	}

	public function handle(): void
	{
		ini_set('display_errors', '0');
		header('Cache-Control: no-store');
		try {
			$action = $_GET['action'] ?? 'state';
			$method = is_string($action) ? (self::METHODS[$action] ?? null) : null;
			if (!$method) {
				throw new AuthProblem(404, 'Authentication route not found.');
			}
			if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $method) {
				header('Allow: ' . $method);
				throw new AuthProblem(405, 'Method not allowed.');
			}

			$this->config = is_file($this->configPath) ? require $this->configPath : [];
			$this->features = AuthConfig::features($this->webRoot);
			$this->session = new AuthSession($this->config['auth'] ?? []);

			$input = $method === 'POST' ? $this->postInput() : [];
			$result = $this->dispatch($action, $input);
			echo json_encode($result + ['csrfToken' => $this->session->csrf()], JSON_THROW_ON_ERROR);
		} catch (AuthProblem $error) {
			http_response_code($error->status);
			echo json_encode(['error' => $error->getMessage()], JSON_THROW_ON_ERROR);
		} catch (\Throwable $error) {
			error_log('Choir auth: ' . get_class($error) . ' (' . $error->getCode() . ')');
			http_response_code(503);
			echo '{"error":"Sign-in is temporarily unavailable."}';
		}
	}

	private function postInput(): array
	{
		$csrf = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
		if (!hash_equals($this->session->csrf(), $csrf)) {
			throw new AuthProblem(403, 'This request expired. Refresh the page and try again.');
		}
		$contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
		if ($contentType !== 'application/json') {
			throw new AuthProblem(415, 'Expected a JSON request.');
		}
		$body = file_get_contents('php://input', false, null, 0, 16385);
		if ($body === false || strlen($body) > 16384) {
			throw new AuthProblem(413, 'Request is too large.');
		}
		$decoded = json_decode($body, true);
		if (!is_array($decoded)) {
			throw new AuthProblem(400, 'The request is invalid.');
		}
		return $decoded;
	}

	private function dispatch(string $action, array $input): array
	{
		$ip = $_SERVER['REMOTE_ADDR'] ?? 'local';
		if ($action === 'state') {
			$user = $this->session->identity() || $this->session->rememberToken()
				? $this->auth($ip)->currentUser() : null;
			return ['user' => AuthService::profile($user), 'options' => $this->features];
		}
		if ($action === 'login') {
			return ['user' => AuthService::profile($this->auth($ip)->login($input)), 'options' => $this->features];
		}
		if ($action === 'logout') {
			try {
				$token = $this->session->rememberToken();
				if ($token) {
					$this->store()->consumeToken($token, 'remember_me');
				}
			} finally {
				$this->session->setRemember('', 1);
				$this->session->clear();
			}
			return ['user' => null, 'options' => $this->features];
		}

		$admin = null;
		if (in_array($action, ['pending', 'approve', 'invite'], true)) {
			if (!$this->session->identity() && !$this->session->rememberToken()) {
				throw new AuthProblem(403, 'Administrator access is required.');
			}
			$admin = $this->auth($ip)->currentUser();
			if (($admin['role'] ?? null) !== 'admin') {
				throw new AuthProblem(403, 'Administrator access is required.');
			}
		}
		$accounts = new AuthAccounts($this->store(), new AuthMail($this->config['auth'] ?? []), $this->features, $ip);
		return match ($action) {
			'pending' => ['users' => $accounts->pending()],
			'approve' => ['message' => $accounts->approve($input)],
			'invite' => ['message' => $accounts->invite($input, (string) $admin['id'])],
			'signup' => ['message' => $accounts->signUp($input)],
			'verify' => ['message' => $accounts->verify($input)],
			'request-reset' => ['message' => $accounts->requestReset($input)],
			'reset' => ['message' => $accounts->reset($input)],
		};
	}

	private function auth(string $ip): AuthService
	{
		return new AuthService($this->store(), $this->session, $this->features['rememberMe'], $ip);
	}

	private function store(): AuthStore
	{
		return $this->store ??= new AuthStore(AuthConfig::connect($this->config['database'] ?? []));
	}
}
