# Doctor 参数解析

路径 A。CLI 采用 yargs，诊断 API 与已有退出码契约保持不变。

1. `--help` 与 `-h` 均输出含参数说明的帮助。库调用通过传入的输出函数返回内容，不退出宿主进程。
2. 路径支持 `--dist <path>` 和 `--dist=<path>`，支持空格。保留 `--root`、`--dev-url`、`--cdp`、`--extension-id`、`--timeout-ms` 以及 `--json`。
3. 参数缺值、未知选项、非正或非有限超时返回非零，JSON 模式输出单个含 `CLI_INVALID` 的报告。合法检查结果与 API 一致。

通过 CLI 单测及外部打包项目验证。任一未满足即 FAIL。
