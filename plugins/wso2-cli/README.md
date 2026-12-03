# wso2-cli Plugin

Agent skill for WSO2 Cloud through the `ws` CLI (the WSO2 CLI).

## Skills

| Skill | Triggers |
|-------|----------|
| **wso2-cli** | Run `ws`; create, build, deploy or inspect an integration or an AI agent on WSO2 Cloud; deploy a WSO2 Cloud sample; get started on WSO2 Cloud with an empty project |

## Getting Started

See the [installation instructions](../../README.md#installation) in the main README to install this plugin. The skill
drives the `ws` CLI from [wso2/wso2-cli](https://github.com/wso2/wso2-cli#installation) with its `intg` and `am`
products; it offers to install what is missing and has you sign in with `ws login`. Below are some prompts to try.

### Deploying a sample

```
> Deploy the Customer Support Agent sample to my WSO2 Cloud project.
```
```
> What samples can I deploy on WSO2 Cloud?
```

The skill reads the sample's `AGENTS.md` from [wso2/cloud-samples](https://github.com/wso2/cloud-samples), runs each
step with `ws`, waits on builds and deploys, and ends with a chat message to the deployed agent. Run it again and it
picks up where the last session stopped.

### Working with integrations and agents

```
> Build and deploy my orders integration to Development.
```
```
> Attach my Anthropic LLM provider to the support agent and redeploy it.
```
```
> Why did my agent's last build fail?
```

An LLM provider's API key never passes through the agent: the skill gives you the two commands to run in your own
terminal.
